import test from "node:test";
import assert from "node:assert/strict";
import { opportunityDedupeKey, reviewSingleOpportunity, summarizeOpportunityReviews } from "../lib/opportunity-batch-review.mjs";

test("unknown Iranian citizenship, KYC and payout stay review-required", () => {
  const result = reviewSingleOpportunity({ id:"1", title:"Remote task", platform:"Example", proofUrl:"https://example.com/task" });
  assert.equal(result.triageStatus, "review_required");
  assert.ok(result.missingEvidence.includes("citizenship"));
  assert.ok(result.missingEvidence.includes("sanctions"));
  assert.ok(result.missingEvidence.includes("kyc"));
  assert.ok(result.missingEvidence.includes("payout"));
});

test("same canonical source URL gets a duplicate warning but is not deleted or rejected", () => {
  const a = { id:"a", title:"Task", platform:"Example", proofUrl:"https://example.com/task?ref=one" };
  const b = { id:"b", title:"Task copy", platform:"Other", proofUrl:"https://example.com/task?ref=two" };
  assert.equal(opportunityDedupeKey(a), opportunityDedupeKey(b));
  const result = reviewSingleOpportunity(b, "a");
  assert.equal(result.triageStatus, "review_required");
  assert.equal(result.duplicateOf, "a");
  assert.match(result.duplicateReview, /تأیید انسانی/);
});

test("explicit mandatory deposit is the only cost condition that can auto-reject", () => {
  const result = reviewSingleOpportunity({ id:"1", title:"Paid task", platform:"Example", deposit:"سپرده یا خرید اجباری دارد" });
  assert.equal(result.triageStatus, "ineligible");
});

test("summary counts every opportunity and does not remove duplicates", () => {
  const rows = [
    { id:"1", triageStatus:"review_required" },
    { id:"2", triageStatus:"ineligible" },
    { id:"3", triageStatus:"review_required", duplicateOf:"1" }
  ];
  assert.deepEqual(summarizeOpportunityReviews(rows), {
    total:3, eligible:0, ineligible:1, reviewRequired:2, possibleDuplicates:1
  });
});


test("batch review passes explicit Iranian passport rejection into the triage hard stop", () => {
  const result = reviewSingleOpportunity({
    id:"passport-ban", title:"Remote task", platform:"Example",
    proofUrl:"https://example.com/task",
    passportAcceptance:{status:"rejected",country:"Iran"}
  });
  assert.equal(result.triageStatus,"ineligible");
  assert.match(result.triageReason,/پاسپورت یا مدرک هویتی ایرانی/);
});

test("batch review never treats an allowlisted URL and caller quote as verified sanctions evidence", () => {
  const result = reviewSingleOpportunity({
    id:"sanctions-ban", title:"Remote task", platform:"Example",
    proofUrl:"https://example.com/task",
    sanctionsStatus:"applicable sanctions prohibition confirmed",
    sanctionsScope:"iranian_nationality",
    sanctionsEvidenceOfficial:true,
    sanctionsEvidenceQuote:"Iranian nationals are prohibited under this program",
    evidenceByField:{sanctions:"https://ofac.treasury.gov/sanctions-programs-and-country-information"}
  });
  assert.equal(result.triageStatus,"review_required");
  assert.ok(result.missingEvidence.includes("sanctions"));
});

test("unverified or unscoped sanctions remain review-required in batch review", () => {
  const result = reviewSingleOpportunity({
    id:"unknown-sanctions", title:"Remote task", platform:"Example",
    proofUrl:"https://example.com/task",
    sanctionsStatus:"applicable sanctions prohibition confirmed",
    sanctionsScope:"general",
    sanctionsEvidenceOfficial:false,
    sanctionsEvidenceQuote:"Iran is mentioned",
    evidenceByField:{sanctions:"https://official.example/sanctions"}
  });
  assert.equal(result.triageStatus,"review_required");
  assert.notEqual(result.triageStatus,"ineligible");
});
