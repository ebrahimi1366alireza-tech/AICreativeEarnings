import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const createRoute = read("../app/api/verification-handoffs/route.ts");
const updateRoute = read("../app/api/verification-handoffs/[id]/route.ts");
const migration = read("../supabase/migrations/202612140002_harden_human_handoff_owner_and_status.sql");

test("handoff creation validates UUID and expiry before writing", () => {
  assert.match(createRoute, /const UUID = \/\^\[0-9a-f\]/);
  assert.match(createRoute, /!validExpiry\(body\.expiresAt\)/);
  assert.match(createRoute, /timestamp > Date\.now\(\)/);
});

test("handoff job binding is checked against the authenticated owner and stored", () => {
  assert.match(createRoute, /assistant_jobs\?id=eq\./);
  assert.match(createRoute, /select=id,status,checkpoint_key/);
  assert.match(createRoute, /jobs\[0\]\.status !== "paused_for_human"/);
  assert.match(createRoute, /owner_id=eq\./);
  assert.match(createRoute, /assistant_job_id: assistantJobId/);
  assert.match(createRoute, /assistant_job_id,action_type/);
});

test("client API cannot set verified, expired, needs_review, or rejected", () => {
  assert.match(updateRoute, /\["opened","notified","user_marked_complete"\]/);
  assert.doesNotMatch(updateRoute, /"verified"|"expired"|"needs_review"|"rejected"/);
  assert.match(updateRoute, /verified: false/);
});

test("database enforces same-owner job binding and blocks privileged statuses", () => {
  assert.match(migration, /add column if not exists assistant_job_id uuid/i);
  assert.match(migration, /foreign key \(owner_id, assistant_job_id\)/i);
  assert.match(migration, /references public\.assistant_jobs\(owner_id, id\)/i);
  assert.match(migration, /on delete set null \(assistant_job_id\)/i);
  assert.match(migration, /status = 'pending_user'/i);
  assert.match(migration, /status in \('opened', 'notified', 'user_marked_complete'\)/i);
  assert.match(migration, /revoke insert, update on public\.human_verification_handoffs from public, anon, authenticated/i);
  assert.match(migration, /grant insert \(owner_id, assistant_job_id, action_type, title, description, provider_url, platform, opportunity_id, status, expires_at\)/i);
  assert.match(migration, /grant update \(status, updated_at, user_completed_at\)/i);
});
