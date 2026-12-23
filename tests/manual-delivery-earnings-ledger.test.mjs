import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612130003_assistant_manual_delivery_earnings.sql");
const deliveryRoute = read("../app/api/assistants/jobs/[id]/delivery/route.ts");
const reviewRoute = read("../app/api/assistants/jobs/[id]/review/route.ts");
const earningsRoute = read("../app/api/assistants/jobs/[id]/earnings/route.ts");
const ui = read("../app/components/manual-delivery-ledger.tsx");
const pipeline = read("../app/components/assistant-pipeline.tsx");

test("manual delivery records are owner-scoped and can only reference the exact human-approved artifact", () => {
  assert.match(migration, /create table if not exists public\.assistant_manual_deliveries/i);
  assert.match(migration, /unique \(owner_id, job_id, artifact_sha256\)/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on table public\.assistant_manual_deliveries from anon, authenticated/i);
  assert.match(migration, /decision = 'approved_for_manual_delivery'/i);
  assert.match(migration, /delivery_status = 'user_confirmed_manual_delivery'/i);
});

test("manual delivery endpoint requires owner authentication, current artifact hash and explicit user confirmation", () => {
  assert.match(deliveryRoute, /getSupabaseUser\(token\)/);
  assert.match(deliveryRoute, /owner_id=eq\.\$\{encodeURIComponent\(ownerId\)\}/);
  assert.match(deliveryRoute, /resolveOwnedDeliverable/);
  assert.match(deliveryRoute, /reviewApproved|decision=eq\.approved_for_manual_delivery/);
  assert.match(deliveryRoute, /body\?\.confirmed !== true/);
  assert.match(deliveryRoute, /externalDeliveryPerformed: false/);
  assert.match(deliveryRoute, /result\.earningsDraft/);
  assert.match(deliveryRoute, /structuredLedgerDraft/);
  assert.match(deliveryRoute, /verification_status: "user_attested_only"/);
  assert.match(deliveryRoute, /userConfirmedManualDelivery: true/);
  assert.match(reviewRoute, /assistant_manual_deliveries\?owner_id=eq/);
  assert.match(reviewRoute, /پس از ثبت تحویل دستی، تغییر تصمیم بازبینی مجاز نیست/);
  assert.match(reviewRoute, /status: 409/);
});

test("earnings ledger keeps payment claims user-attested and uses exact decimal validation", () => {
  assert.match(migration, /verification_status text not null default 'user_attested_only'/);
  assert.match(migration, /check \(verification_status = 'user_attested_only'\)/);
  assert.match(earningsRoute, /auditEarning\(/);
  assert.match(earningsRoute, /transactionReference,\\s*evidenceReference,\\s*paymentDate,\\s*notes/);
  assert.match(earningsRoute, /referenceRecorded: audited\\.referenceRecorded/);
  assert.match(earningsRoute, /referenceVerification: audited\\.referenceVerification/);
  assert.match(earningsRoute, /audited\\.status === "amount_mismatch"/);
  assert.match(earningsRoute, /parsedDate\\.getUTCDate\\(\\) !== day/);
  assert.doesNotMatch(earningsRoute, /Number\(expectedAmount\)|Number\(receivedAmount\)|Number\(feeAmount\)/);
  assert.match(earningsRoute, /independentlyVerified: false/);
  assert.match(earningsRoute, /paymentVerification: "user_attested_only"/);
  assert.match(earningsRoute, /assistant_manual_deliveries\?owner_id=eq/);
  assert.match(earningsRoute, /assistant_jobs\?id=eq/);
  assert.match(earningsRoute, /assistant_deliverable_reviews\?owner_id=eq/);
  assert.match(earningsRoute, /artifact_sha256=eq\.\$\{artifactSha256\}/);
  assert.match(earningsRoute, /delivery_status=eq\.user_confirmed_manual_delivery/);
  assert.match(earningsRoute, /resolveOwnedDeliverable/);
});

test("manual delivery and earnings UI is connected to task history and does not send externally", () => {
  assert.match(pipeline, /import ManualDeliveryLedger from "\.\/manual-delivery-ledger"/);
  assert.match(pipeline, /<ManualDeliveryLedger runId=\{item\.id\} \/>/);
  assert.match(ui, /تأیید می‌کنم تحویل این نسخه را شخصاً خارج از برنامه انجام داده‌ام/);
  assert.match(ui, /paymentStatus/);
  assert.match(ui, /EarningsAuditSummary/);
  assert.match(ui, /نتیجه حسابرسی مبلغ/);
  assert.match(ui, /مبلغ واردشده با انتظار ثبت‌شده برابر نیست/);
  assert.match(ui, /کیف پول یا بلاکچین بررسی نشده است/);
  assert.match(ui, /هیچ پیامی ارسال یا فایلی بارگذاری نمی‌شود/);
  assert.match(ui, /کیف پول یا بلاکچین بررسی نمی‌شود/);
});
test("manual delivery and earnings endpoints reject production-plan-only outputs", () => {
  assert.match(deliveryRoute, /loaded\.deliveryEligible === false/);
  assert.match(deliveryRoute, /ثبت تحویل مسدود است/);
  assert.match(earningsRoute, /deliverable\.deliveryEligible === false/);
  assert.match(earningsRoute, /فایل نهایی قابل تحویل یا ثبت درآمد نیست/);
});
