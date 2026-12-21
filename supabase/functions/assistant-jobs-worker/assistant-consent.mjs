export const REQUIRED_ASSISTANT_CONSENTS = Object.freeze([
  "opportunity_triage",
  "creative_production",
  "quality_review",
  "delivery_preparation",
  "earnings_audit"
]);

export function isModelCostApproved(policy) {
  return policy?.freeTierConfirmed === true || policy?.paidUsageApproved === true;
}

export function shouldAllowExternalProcessing(jobPayload, consentRows, costPolicy) {
  if (jobPayload?.allowExternalProcessing !== true || !isModelCostApproved(costPolicy)) return false;
  if (!Array.isArray(consentRows)) return false;
  return REQUIRED_ASSISTANT_CONSENTS.every((assistantId) => {
    const matches = consentRows.filter((row) => row?.assistant_id === assistantId);
    return matches.length === 1 && matches[0]?.granted === true;
  });
}

/**
 * Read-only browser work uses a separate provider and a separate, explicit
 * per-job authorization. It must not be coupled to consent for AI model calls.
 */
export function shouldAllowBrowserProcessing(jobPayload) {
  return jobPayload?.taskType === "task_execution" &&
    jobPayload?.contentType === "browser_task" &&
    jobPayload?.browserAutomationApproved === true &&
    jobPayload?.meteredBrowserUsageApproved === true &&
    jobPayload?.budgetApproved === true;
}
