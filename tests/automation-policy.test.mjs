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


test("live opportunity pipeline exposes internal automation separately from eligibility approval", async () => {
  const { runAssistantPipeline } = await import("../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs");
  const result = await runAssistantPipeline({
    id: "automation-policy-fixture", taskType: "opportunity", title: "Creative task",
    sourceUrl: "https://market.example/task", countryCheck: "unknown",
    citizenshipAcceptance: "unknown", phoneVerification: "unknown", payout: "unknown",
    deposit: "unknown", kyc: "unknown", minimum: "unknown", fee: "unknown"
  }, { opportunityWorkflowEnabled: true });
  assert.equal(result.ok, true);
  assert.equal(result.automationPolicy.decision, "review_required");
  assert.equal(result.automationPolicy.autoApproved, false);
  assert.equal(result.automationPolicy.internalTasksAllowed, true);
  assert.equal(result.automationPolicy.externalActionsAllowed, false);
  assert.ok(result.automationPolicy.riskLabels.includes("احراز هویت نامشخص"));
});


test("Persian mandatory subscription and signup costs are hard-blocked even when phrased as text", () => {
  const result = evaluateAutomationPolicy({
    eligibilityStatus: "review_required", mandatoryUpfrontCost: "هزینه ثبت‌نام یا اشتراک اجباری دارد"
  });
  assert.equal(result.decision, "blocked");
  assert.equal(result.internalTasksAllowed, false);
  assert.equal(result.mandatoryUpfrontCost, true);
});
