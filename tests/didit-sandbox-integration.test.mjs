import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const createRoute = read("../app/api/kyc/didit/session/route.ts");
const webhook = read("../supabase/functions/didit-webhook/index.ts");
const sessionMigration = read("../supabase/migrations/202612240001_didit_sandbox_session_columns.sql");
const webhookMigration = read("../supabase/migrations/202612240002_didit_sandbox_webhook.sql");
const card = read("../app/components/didit-kyc-card.tsx");

test("Didit button refreshes the app auth session before calling the KYC route", () => {
  assert.match(card, /fetch\("\/api\/auth\/status"/);
  assert.match(card, /authState\.connected !== true/);
  assert.match(card, /credentials: "same-origin"/);
});

test("Didit API independently refreshes an expired access cookie using the refresh cookie", () => {
  assert.match(createRoute, /creativeops_supabase_refresh/);
  assert.match(createRoute, /token\?grant_type=refresh_token/);
  assert.match(createRoute, /supabaseAuthRequest/);
  assert.match(createRoute, /setSupabaseSessionCookies/);
  assert.match(createRoute, /refreshedSession/);
  assert.match(createRoute, /function respond\(session: AuthenticatedSession/);
});

test("Didit session creation is authenticated, sandbox-only and rejects live keys", () => {
  assert.match(createRoute, /getSupabaseUser/);
  assert.match(createRoute, /environment !== "sandbox"/);
  assert.match(createRoute, /startsWith\("sk_test_"\)/);
  assert.match(createRoute, /DIDIT_WORKFLOW_ID/);
  assert.doesNotMatch(createRoute, /sk_live_/);
});

test("Didit webhook authenticates signed fresh sandbox status events", () => {
  assert.match(webhook, /@didit-protocol\/sdk-node/);
  assert.match(webhook, /webhooks\.verify\(raw, request\.headers, secrets\)/);
  assert.match(webhook, /DIDIT_WEBHOOK_SECRET_PREVIOUS/);
  assert.match(webhook, /Invalid or stale webhook signature/);
  assert.match(webhook, /event\.environment !== "sandbox"/);
  assert.match(webhook, /event\.webhook_type !== "status\.updated"/);
  assert.match(webhook, /process_didit_sandbox_webhook/);
});

test("only a signed provider webhook can promote a handoff to verified", () => {
  assert.match(webhookMigration, /when 'Approved' then 'verified'/);
  assert.match(webhookMigration, /to service_role/);
  assert.ok(webhookMigration.includes("current_status in ('rejected', 'expired')"));
  assert.match(sessionMigration, /revoke insert \(provider, didit_environment/);
  assert.match(sessionMigration, /revoke update \(provider, didit_environment/);
});

test("the user is sent to Didit's hosted page and is warned about sandbox limitations", () => {
  assert.match(card, /Browser\.open/);
  assert.match(card, /Sandbox/);
  assert.match(card, /پاسپورت ایرانی/);
  assert.match(card, /عکس پاسپورت و داده چهره در اپ ذخیره نمی‌شود/);
});
