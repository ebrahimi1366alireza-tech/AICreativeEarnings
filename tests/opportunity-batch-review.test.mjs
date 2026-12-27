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

test("batch review forwards an explicit Iranian passport rejection to the hard-stop gate", () => {
  const result = reviewSingleOpportunity({
    id:"passport-ban", title:"Remote task", platform:"Example",
    proofUrl:"https://example.com/task",
    passportAcceptance:{ status:"rejected", country:"Iran" }
  });
  assert.equal(result.triageStatus, "ineligible");
  assert.match(result.triageReason, /پاسپورت یا مدرک هویتی ایرانی/);
});

test("batch review forwards official, scoped sanctions evidence without treating generic country lists as proof", () => {
  const base = {
    id:"sanctions", title:"Remote task", platform:"Example",
    proofUrl:"https://example.com/task",
    sanctionsStatus:"applicable sanctions prohibition confirmed",
    sanctionsScope:"iranian_nationality",
    sanctionsEvidenceOfficial:true,
    sanctionsEvidenceQuote:"Iranian nationals are prohibited by sanctions",
    evidenceByField:{sanctions:"https://official.example/sanctions"}
  };
  const confirmed = reviewSingleOpportunity(base);
  assert.equal(confirmed.triageStatus, "ineligible");
  const generic = reviewSingleOpportunity({
    ...base,
    sanctionsStatus:"unknown",
    sanctionsEvidenceOfficial:false,
    sanctionsEvidenceQuote:"Some countries may be restricted"
  });
  assert.equal(generic.triageStatus, "review_required");
});
