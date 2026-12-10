import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/202612100001_assistant_jobs_scheduled_discovery_dedupe.sql", import.meta.url),
  "utf8"
);

test("scheduled assistant discoveries have a database-enforced owner-scoped dedupe key", () => {
  assert.match(migration, /discovery_key text\s+generated always/i);
  assert.match(migration, /payload->>'discoverySource'\s*=\s*'scheduled'/i);
  assert.match(migration, /create unique index if not exists assistant_jobs_owner_discovery_key_uq/i);
  assert.match(migration, /on public\.assistant_jobs \(owner_id, discovery_key\)/i);
});
