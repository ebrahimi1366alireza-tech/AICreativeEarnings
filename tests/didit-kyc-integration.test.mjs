import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Didit session creation is authenticated, consent-gated, and sandbox-first", () => {
  const route = read("app/api/kyc/didit/session/route.ts");
  assert.match(route, /getSupabaseUser/);
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /DIDIT_ENVIRONMENT === "live" \? "live" : "sandbox"/);
  assert.match(route, /DIDIT_SANDBOX_API_KEY/);
  assert.match(route, /DIDIT_SANDBOX_WORKFLOW_ID/);
  assert.match(route, /vendor_data: vendorReference/);
  assert.match(route, /parsed\.hostname === "verify\.didit\.me"/);
  assert.match(route, /didit_session_id: sessionId/);
  assert.doesNotMatch(route, /console\.(?:log|error)\([^\n]*(?:passport|selfie|decision)/i);
});

test("Didit webhook authenticates full canonical payload and rejects replays", () => {
  const webhook = read("supabase/functions/didit-kyc-webhook/index.ts");
  assert.match(webhook, /x-signature-v2/);
  assert.match(webhook, /x-signature-v2-previous/);
  assert.match(webhook, /Math\.abs\(Math\.floor\(Date\.now\(\) \/ 1000\) - timestamp\) > 300/);
  assert.match(webhook, /HMAC/);
  assert.match(webhook, /didit_webhook_events\?on_conflict=event_id/);
  assert.doesNotMatch(webhook, /x-signature-simple/);
});

test("a KYC result is verified only when ID, liveness, and face-match are all approved", () => {
  const webhook = read("supabase/functions/didit-kyc-webhook/index.ts");
  assert.match(webhook, /ID_VERIFICATION/);
  assert.match(webhook, /LIVENESS/);
  assert.match(webhook, /FACE_MATCH/);
  assert.match(webhook, /id_verifications/);
  assert.match(webhook, /liveness_checks/);
  assert.match(webhook, /face_matches/);
  assert.match(webhook, /return decision && typeof decision === "object" && approvedFeatureSet/);
});

test("the client cannot mark a Didit session verified by pressing a button", () => {
  const component = read("app/components/human-verification-center.tsx");
  assert.match(component, /با ارسال پاسپورت، سلفی و داده‌های زیست‌سنجی به Didit/);
  assert.match(component, /item\.provider!=="didit"/);
  assert.match(component, /نتیجه رسمی Didit/);
  const migration = read("supabase/migrations/20261224002000_didit_kyc_sessions.sql");
  assert.match(migration, /revoke all on table public\.didit_webhook_events from public, anon, authenticated/);
  assert.match(migration, /grant all on table public\.didit_webhook_events to service_role/);
});

test("the linked KYC notice discloses Didit processing and unresolved legal contact", () => {
  const notice = read("app/privacy/kyc/page.tsx");
  assert.match(notice, /تصویر سلفی/);
  assert.match(notice, /تا یک سال/);
  assert.match(notice, /نام حقوقی بهره‌بردار و راه تماس رسمی/);
  assert.match(notice, /sandbox/);
});

test("users cannot downgrade or self-approve a Didit provider result", () => {
  const hardening = read("supabase/migrations/20261224002001_harden_didit_client_status.sql");
  assert.match(hardening, /status not in/);
  assert.match(hardening, /verified/);
  assert.match(hardening, /provider = 'manual'/);
  assert.match(hardening, /status in/);
});

test("webhook ordering uses provider event creation time, not retry timestamp", () => {
  const webhook = read("supabase/functions/didit-kyc-webhook/index.ts");
  assert.match(webhook, /event\.created_at/);
  assert.match(webhook, /provider_event_timestamp: eventUpdatedAt/);
  assert.match(webhook, /provider_event_timestamp\.lt\.\$\{eventUpdatedAt\}/);
});

test("Didit server credentials are documented as private environment variables", () => {
  const env = read(".env.example");
  assert.match(env, /DIDIT_ENVIRONMENT=sandbox/);
  assert.match(env, /DIDIT_SANDBOX_API_KEY=/);
  assert.match(env, /DIDIT_SANDBOX_WORKFLOW_ID=/);
  assert.match(env, /DIDIT_LIVE_API_KEY=/);
});

test("the handoff API blocks manual completion for Didit sessions", () => {
  const route = read("app/api/verification-handoffs/[id]/route.ts");
  assert.match(route, /body\.status === "user_marked_complete"/);
  assert.match(route, /provider=neq\.didit/);
});
