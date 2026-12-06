import test from "node:test";
import assert from "node:assert/strict";
import { mapAssistantRunToOpportunity } from "../lib/assistant-opportunity-map.mjs";

const run = {
  id: "ca639e4c-d175-4724-9818-a84847a8af89",
  title: "Freelance Writer",
  status: "review_required",
  createdAt: "2026-12-06T18:41:02.893Z",
  payload: {
    taskType: "opportunity",
    sourceUrl: "https://remotive.com/remote-jobs/writing/freelance-writer-1185979",
    platform: "Remotive",
    message: "Description\\nبودجه اعلامی: $50-$75 /hour\\nPayment details unknown",
    specifications: "دسته فرصت: نوشتن و مقاله\\nنوع: freelance",
    countryCheck: "هنوز بررسی نشده",
    citizenshipAcceptance: "هنوز بررسی نشده",
    payout: "روش پرداخت و مسیر برداشت هنوز تأیید نشده",
    payoutProvider: "نامشخص",
    withdrawalRoute: "نامشخص",
    deposit: "نامشخص",
    paymentAsset: "نامشخص",
    network: "نامشخص",
    minimum: "نامشخص",
    fee: "نامشخص",
    kyc: "نامشخص",
    phoneVerification: "نامشخص"
  },
  result: {
    ok: true,
    taskType: "opportunity",
    stages: [{
      id: "opportunity_triage",
      output: {
        score: 10,
        status: "review_required",
        reason: "شواهد رسمی برای کشور و پرداخت هنوز کامل نیست.",
        missingEvidence: ["country", "citizenship", "kyc", "payout"]
      }
    }]
  }
};

test("maps an assistant-reviewed opportunity into the workspace without inventing eligibility", () => {
  const item = mapAssistantRunToOpportunity(run);
  assert.ok(item);
  assert.equal(item.title, "Freelance Writer");
  assert.equal(item.platform, "Remotive");
  assert.equal(item.pay, "$50-$75 /hour");
  assert.equal(item.stream, "نوشتن و مقاله");
  assert.equal(item.proofUrl, run.payload.sourceUrl);
  assert.equal(item.triageStatus, "review_required");
  assert.equal(item.country, "هنوز بررسی نشده");
  assert.equal(item.payout, "روش پرداخت و مسیر برداشت هنوز تأیید نشده");
  assert.deepEqual(item.missingEvidence, ["country", "citizenship", "kyc", "payout"]);
  assert.equal(item.reviewedAt, run.createdAt);
});

test("does not expose queued, failed, non-opportunity or malformed source records in the workspace", () => {
  assert.equal(mapAssistantRunToOpportunity({ ...run, status: "queued" }), null);
  assert.equal(mapAssistantRunToOpportunity({ ...run, status: "failed" }), null);
  assert.equal(mapAssistantRunToOpportunity({ ...run, payload: { ...run.payload, taskType: "production" } }), null);
  assert.equal(mapAssistantRunToOpportunity({ ...run, payload: { ...run.payload, sourceUrl: "javascript:alert(1)" } }), null);
  assert.equal(mapAssistantRunToOpportunity({ ...run, payload: { ...run.payload, sourceUrl: "https://user:pass@example.com/x" } }), null);
});

test("dedicated local workspace IDs remain stable for repeated polling", () => {
  const first = mapAssistantRunToOpportunity(run);
  const second = mapAssistantRunToOpportunity(run);
  assert.equal(first.id, second.id);
  assert.equal(first.proofUrl, second.proofUrl);
});
