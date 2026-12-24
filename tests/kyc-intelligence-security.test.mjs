import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../app/api/kyc-intelligence/route.ts");
const component = read("../app/components/kyc-payment-intelligence.tsx");
const migration = read("../supabase/migrations/20261224000732_kyc_platform_intelligence_cloud_sync.sql");

test("KYC cloud API requires a verified signed-in Supabase user", () => {
  assert.match(route, /getSupabaseUser\(token\)/);
  assert.match(route, /status: 401/);
  assert.match(route, /creativeops_supabase_access/);
  assert.match(route, /Cache-Control.*no-store/);
});

test("KYC persistence is owner-scoped and denies anonymous database access", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /owner_id = auth\.uid\(\)/i);
  assert.match(migration, /revoke all on public\.kyc_platform_intelligence from anon/i);
  assert.match(migration, /revoke all on public\.kyc_user_context from anon/i);
  assert.match(migration, /grant select, insert, update, delete on public\.kyc_platform_intelligence to authenticated/i);
  assert.match(migration, /grant select, insert, update, delete on public\.kyc_user_context to authenticated/i);
});

test("KYC API only persists approved non-sensitive evidence fields", () => {
  assert.match(route, /const allowedKeys = new Set/);
  assert.match(route, /evidenceByDimension/);
  assert.match(route, /validEvidenceByDimension/);
  assert.match(route, /value === "" \|\|/);
  assert.match(route, /evidenceUrl as string/);
  assert.match(component, /validMainEvidence/);
  assert.match(component, /value === "" \|\| value.startsWith/);
  assert.match(route, /allowedKeys\.has\(key\)/);
  assert.doesNotMatch(route, /passportImage|faceImage|biometricTemplate|privateKey|password|otp/i);
  assert.match(route, /owner_id: auth\.user\.id/);
  assert.match(route, /on_conflict=owner_id,record_id/);
});

test("KYC interface loads from and saves to authenticated cloud storage", () => {
  assert.match(component, /fetch\("\/api\/kyc-intelligence", \{ cache: "no-store" \}\)/);
  assert.match(component, /method: "PUT"/);
  assert.match(component, /remoteReady/);
  assert.match(component, /ذخیره محلی فعال است/);
});

test("unknown provider eligibility is not upgraded to accepted by default", () => {
  assert.match(component, /iranianPassport:"unknown"/);
  assert.match(component, /kyc:"unknown"/);
  assert.match(component, /هیچ وضعیت نامشخصی پذیرفته‌شده فرض نمی‌شود/);
  assert.match(component, /dimensionEvidenceComplete/);
  assert.match(component, /evidence\.residence/);
  assert.match(component, /evidence\.payout/);
  assert.match(component, /evidence\.kyc/);
  assert.match(component, /evidence\.fees/);
});

test("Superteam regional pages are not treated as proof of account, passport or payout approval", () => {
  assert.match(component, /countryAccessByResidence: \{ AM: "unknown" as const, IR: "unknown" as const \}/);
  assert.match(component, /passportAcceptanceByCitizenship: \{ IR: "unknown" as const \}/);
  assert.match(component, /superteam\.fun\/earn\/regions\/armenia/);
  assert.doesNotMatch(component, /citizenship: "https:\/\/superteam\.fun\/earn\/regions\/iran"/);
  assert.match(component, /payout:"unknown" as const/);
});

test("KYC component, API and migration resolve to the focused KYC regression suite", () => {
  const mapping = JSON.parse(read("../test-map.json"));
  for (const path of [
    "app/api/kyc-intelligence/route.ts",
    "app/components/kyc-payment-intelligence.tsx",
    "supabase/migrations/20261224000732_kyc_platform_intelligence_cloud_sync.sql",
    "tests/kyc-intelligence-security.test.mjs"
  ]) {
    const rule = mapping.rules.find(item => new RegExp(item.pattern).test(path));
    assert.ok(rule, `No test mapping for ${path}`);
    assert.ok(rule.tests.includes("tests/kyc-intelligence-security.test.mjs"), `Missing KYC regression test for ${path}`);
  }
});
