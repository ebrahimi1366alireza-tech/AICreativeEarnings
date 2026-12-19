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
  // Saved assistant switches and per-job consent do not authorize unapproved model spend.
  if (jobPayload?.allowExternalProcessing !== true || !isModelCostApproved(costPolicy)) return false;
  if (!Array.isArray(consentRows)) return false;
  return REQUIRED_ASSISTANT_CONSENTS.every((assistantId) => {
    const matches = consentRows.filter((row) => row?.assistant_id === assistantId);
    return matches.length === 1 && matches[0]?.granted === true;
  });
}
