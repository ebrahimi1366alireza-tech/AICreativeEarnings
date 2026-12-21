import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612130002_assistant_deliverable_human_reviews.sql");
const route = read("../app/api/assistants/jobs/[id]/review/route.ts");

test("deliverable review decisions are owner-scoped and limited to explicit human choices", () => {
  assert.ok(migration.includes("create table if not exists public.assistant_deliverable_reviews"));
  assert.ok(migration.includes("approved_for_manual_delivery"));
  assert.ok(migration.includes("revision_requested"));
  assert.ok(migration.toLowerCase().includes("enable row level security"));
  assert.ok(migration.includes("unique (owner_id, job_id)"));
});

test("review endpoint resolves the current owner-scoped private deliverable", () => {
  assert.ok(route.includes("getSupabaseUser(accessToken)"));
  assert.ok(route.includes("owner_id=eq.${encodeURIComponent(user.id)}"));
  assert.ok(route.includes("resolveOwnedDeliverable"));
  assert.ok(route.includes("artifact_sha256: deliverable.artifactSha256"));
  assert.ok(route.includes("externalDeliveryPerformed: false"));
  assert.ok(route.includes("earningsRecorded: false"));
});
