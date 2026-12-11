import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAutomationPolicy } from "../supabase/functions/assistant-jobs-worker/automation-policy.mjs";

test("unknown country, KYC, payout, or evidence never auto-approves an opportunity", () => {
  const result = evaluateAutomationPolicy({
    eligibilityStatus: "review_required", evidenceVerification: "not_verified",
    missingEvidence: ["country", "kyc", "payout", "content_verification"],
    mandatoryUpfrontCost: null, costEvidenceVerified: false
  });
  assert.equal(result.decision, "review_required");
  assert.equal(result.autoApproved, false);
  assert.equal(result.internalTasksAllowed, true);
  assert.ok(result.riskLabels.includes("احراز هویت نامشخص"));
  assert.ok(result.riskLabels.includes("شرایط کشور محل اقامت نامشخص"));
  assert.equal(result.externalActionsAllowed, false);
});

test("verified zero-cost eligibility permits internal preparation only", () => {
  const result = evaluateAutomationPolicy({
    eligibilityStatus: "eligible", evidenceVerification: "verified",
    missingEvidence: [], mandatoryUpfrontCost: false, costEvidenceVerified: true
  });
  assert.equal(result.decision, "auto_approved_for_internal_processing");
  assert.equal(result.autoApproved, true);
  assert.equal(result.internalTasksAllowed, true);
  assert.equal(result.externalActionsAllowed, false);
  assert.ok(result.humanApprovalRequiredFor.includes("identity_or_kyc_submission"));
  assert.ok(result.humanApprovalRequiredFor.includes("purchase_or_fund_transfer"));
});

test("confirmed ineligibility or mandatory upfront cost blocks all internal task execution", () => {
  for (const input of [
    { eligibilityStatus: "ineligible", mandatoryUpfrontCost: false },
    { eligibilityStatus: "review_required", mandatoryUpfrontCost: true }
  ]) {
    const result = evaluateAutomationPolicy(input);
    assert.equal(result.decision, "blocked");
    assert.equal(result.internalTasksAllowed, false);
    assert.deepEqual(result.internalTasks, []);
    assert.equal(result.externalActionsAllowed, false);
  }
});
