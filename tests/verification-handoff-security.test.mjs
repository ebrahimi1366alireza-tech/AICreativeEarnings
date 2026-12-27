import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const createRoute = read("../app/api/verification-handoffs/route.ts");
const actionCenter = read("../app/components/registration-action-center.tsx");
const updateRoute = read("../app/api/verification-handoffs/[id]/route.ts");
const migration = read("../supabase/migrations/202612140002_harden_human_handoff_owner_and_status.sql");
const checkpointMigration = read("../supabase/migrations/202612140003_assistant_job_lease_checkpoint_cas.sql");
const revokeResumeMigration = read("../supabase/migrations/202612140004_revoke_user_triggered_job_resume.sql");
const currentHandoffMigration = read("../supabase/migrations/202612140005_bind_active_handoff_to_current_checkpoint.sql");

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

test("a prior active handoff is expired when the job moves to a different checkpoint", () => {
  assert.match(currentHandoffMigration, /checkpoint_key is distinct from v_checkpoint_key/i);
  assert.match(currentHandoffMigration, /checkpoint_key = v_checkpoint_key/i);
  assert.match(currentHandoffMigration, /status = 'expired'/i);
  assert.match(currentHandoffMigration, /grant execute on function[\s\S]*to service_role/i);
  assert.match(currentHandoffMigration, /from public, anon, authenticated/i);
});

test("authenticated users cannot call the legacy resume RPC", () => {
  assert.match(revokeResumeMigration, /revoke all on function public\.complete_assistant_human_handoff\(uuid\)/i);
  assert.doesNotMatch(updateRoute, /complete_assistant_human_handoff/);
});

 
test("KYC handoffs require explicit eligibility review and an official HTTPS evidence URL", () => {
  assert.match(createRoute, /const KYC_TYPES = new Set\(\["passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof"\]\)/);
  assert.match(createRoute, /KYC_TYPES\.has\(body\.actionType\)[\s\S]*body\.eligibilityReviewed !== true[\s\S]*!validProviderUrl\(body\.eligibilityEvidenceUrl\)/);
  assert.match(createRoute, /منبع رسمی بررسی شرایط:/);
  assert.match(createRoute, /body\.residenceEvidenceUrl !== undefined && !validProviderUrl\(body\.residenceEvidenceUrl\)/);
});

test("non-KYC registration checkpoints are not forced through KYC eligibility review", () => {
  assert.match(createRoute, /if \(KYC_TYPES\.has\(body\.actionType\) &&/);
  assert.match(createRoute, /KYC_TYPES\.has\(body\.actionType\) \? \(body\.description/);
  assert.match(actionCenter, /action\.kind === "face" \? "other_human_action"/);
  assert.match(actionCenter, /action\.kind === "document" \? "other_human_action"/);
});
