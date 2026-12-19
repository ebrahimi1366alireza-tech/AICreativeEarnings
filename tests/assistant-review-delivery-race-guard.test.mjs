import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261217000100_serialize_assistant_review_delivery_gates.sql", import.meta.url),
  "utf8"
);

test("review and delivery triggers serialize on the same owner/job advisory lock", () => {
  assert.equal((migration.match(/pg_advisory_xact_lock\(/g) || []).length, 2);
  assert.match(migration, /hashtextextended\(new\.owner_id::text \|\| ':' \|\| new\.job_id::text, 0\)/);
  assert.match(migration, /before insert or update on public\.assistant_deliverable_reviews/i);
  assert.match(migration, /before insert on public\.assistant_manual_deliveries/i);
});

test("a confirmed delivery prevents later review mutation", () => {
  assert.match(migration, /if exists \([\s\S]*from public\.assistant_manual_deliveries d[\s\S]*d\.owner_id = new\.owner_id[\s\S]*d\.job_id = new\.job_id[\s\S]*\)/i);
  assert.match(migration, /review cannot be changed after manual delivery/i);
  assert.match(migration, /new\.owner_id <> old\.owner_id or new\.job_id <> old\.job_id/i);
  assert.match(migration, /review ownership and job binding are immutable/i);
});

test("manual delivery requires approval for the exact artifact hash", () => {
  assert.match(migration, /r\.artifact_sha256 = new\.artifact_sha256/i);
  assert.match(migration, /r\.decision = 'approved_for_manual_delivery'/i);
  assert.match(migration, /manual delivery requires approval for the exact artifact/i);
});

test("guard functions are security definer with a fixed search path", () => {
  assert.equal((migration.match(/security definer/gi) || []).length, 2);
  assert.equal((migration.match(/set search_path = pg_catalog, public/gi) || []).length, 2);
  assert.match(migration, /revoke all on function public\.guard_assistant_deliverable_review_delivery_race\(\) from public, anon, authenticated/i);
  assert.match(migration, /revoke all on function public\.guard_assistant_manual_delivery_review\(\) from public, anon, authenticated/i);
});

test("video/audio production plans cannot be approved or manually delivered", () => {
  assert.match(migration, /new\.decision = 'approved_for_manual_delivery'[\s\S]*?production_plan_draft/i);
  assert.match(migration, /j\.result #>> '\{capability,outputMode\}' = 'production_plan_draft'/i);
  assert.equal((migration.match(/or coalesce\(j\.result #>> '\{capability,id\}', j\.payload->>'contentType', j\.payload->>'taskCategory'\) in \('video','audio'\)/gi) || []).length, 2);
  assert.doesNotMatch(migration, /outputMode\}' is null[\s\S]{0,180}coalesce\(j\.result #>> '\{capability,id\}'/i);
  assert.match(migration, /production plan only outputs cannot be approved for delivery/i);
  assert.match(migration, /production plan only outputs cannot be manually delivered/i);
  assert.equal((migration.match(/Production plan only outputs cannot be/g) || []).length, 2);
});
