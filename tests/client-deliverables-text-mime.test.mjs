import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612140001_allow_text_asset_uploads.sql");
const uploadPolicy = read("../lib/asset-upload-policy.mjs");

const textMimeTypes = [
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/csv",
  "application/json",
  "text/json"
];

test("private deliverables bucket accepts every text MIME type supported by upload validation", () => {
  for (const mime of textMimeTypes) {
    assert.ok(uploadPolicy.includes(mime), "upload validator must accept " + mime);
    assert.ok(migration.includes("'" + mime + "'"), "bucket migration must allow " + mime);
  }
});

test("bucket migration preserves existing MIME types and remains idempotent", () => {
  assert.match(migration, /coalesce\(allowed_mime_types, array\[\]::text\[\]\)/);
  assert.match(migration, /array_agg\(distinct mime_type order by mime_type\)/);
  assert.match(migration, /where id = 'client-deliverables'/);
  assert.match(migration, /if not exists[\s\S]*client-deliverables[\s\S]*raise exception/i);
  assert.doesNotMatch(migration, /public\s*=\s*true/i);
});
