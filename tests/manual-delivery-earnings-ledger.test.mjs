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
  assert.match(deliveryRoute, /job\.status !== "review_required"/);
  assert.match(deliveryRoute, /reviewApproved|decision=eq\.approved_for_manual_delivery/);
  assert.match(deliveryRoute, /body\?\.confirmed !== true/);
  assert.match(deliveryRoute, /externalDeliveryPerformed: false/);
  assert.ok(deliveryRoute.includes(String.raw`content.replace(/\r\n/g, "\n")`));
  assert.match(deliveryRoute, /userConfirmedManualDelivery: true/);
});

test("earnings ledger keeps payment claims user-attested and uses exact decimal validation", () => {
  assert.match(migration, /verification_status text not null default 'user_attested_only'/);
  assert.match(migration, /check \(verification_status = 'user_attested_only'\)/);
  assert.match(earningsRoute, /auditEarning\(/);
  assert.doesNotMatch(earningsRoute, /Number\(expectedAmount\)|Number\(receivedAmount\)|Number\(feeAmount\)/);
  assert.match(earningsRoute, /independentlyVerified: false/);
  assert.match(earningsRoute, /paymentVerification: "user_attested_only"/);
  assert.match(earningsRoute, /assistant_manual_deliveries\?owner_id=eq/);
  assert.match(earningsRoute, /assistant_jobs\?id=eq/);
  assert.match(earningsRoute, /assistant_deliverable_reviews\?owner_id=eq/);
  assert.match(earningsRoute, /artifact_sha256=eq\.\$\{artifactSha256\}/);
  assert.match(earningsRoute, /delivery_status=eq\.user_confirmed_manual_delivery/);
  assert.match(earningsRoute, /job\.status !== "review_required"/);
  assert.ok(earningsRoute.includes(String.raw`content.replace(/\r\n/g, "\n")`));
});

test("manual delivery and earnings UI is connected to task history and does not send externally", () => {
  assert.match(pipeline, /import ManualDeliveryLedger from "\.\/manual-delivery-ledger"/);
  assert.match(pipeline, /<ManualDeliveryLedger runId=\{item\.id\} \/>/);
  assert.match(ui, /تأیید می‌کنم تحویل این نسخه را شخصاً خارج از برنامه انجام داده‌ام/);
  assert.match(ui, /paymentStatus/);
  assert.match(ui, /هیچ پیامی ارسال یا فایلی بارگذاری نمی‌شود/);
  assert.match(ui, /کیف پول یا بلاکچین بررسی نمی‌شود/);
});
  assert.match(reviewRoute, /assistant_manual_deliveries\?owner_id=eq/);
  assert.match(reviewRoute, /پس از ثبت تحویل دستی، تغییر تصمیم بازبینی مجاز نیست/);
  assert.match(reviewRoute, /status: 409/);
