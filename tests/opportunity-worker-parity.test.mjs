import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity as assessLocal } from "../lib/opportunity-triage.mjs";
import { assessOpportunity as assessWorker } from "../supabase/functions/assistant-jobs-worker/opportunity-triage.mjs";

const base = {
  sourceUrl: "https://market.example/listing/1",
  countryCheck: "هنوز بررسی نشده",
  citizenshipAcceptance: "هنوز بررسی نشده",
  payout: "نامشخص",
  deposit: "هنوز بررسی نشده",
  paymentAsset: "نامشخص",
  network: "نامشخص",
  minimum: "نامشخص",
  fee: "نامشخص",
  kyc: "نامشخص"
};

test("cloud worker and local app use the same neutral payout policy", () => {
  const cases = [
    base,
    { ...base, payout: "PayPal / bank transfer", payoutProvider: "PayPal" },
    { ...base, payout: "USDT direct to personal wallet", paymentAsset: "USDT", network: "TRON" },
    { ...base, payout: "gift card", payoutProvider: "Issuer", withdrawalRoute: "redeemable balance" },
    { ...base, payout: "USDC direct to wallet", paymentAsset: "USDC", network: "Base", kyc: "passport and liveness check" }
  ];
  for (const input of cases) assert.deepEqual(assessWorker(input), assessLocal(input));
});

test("unknown payout and eligibility facts stay review-required in the cloud worker", () => {
  const result = assessWorker(base);
  assert.equal(result.status, "review_required");
  assert.equal(result.payoutType, "unknown");
});
