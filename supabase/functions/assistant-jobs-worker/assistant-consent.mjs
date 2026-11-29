export const REQUIRED_ASSISTANT_CONSENTS = Object.freeze([
  "opportunity_triage",
  "creative_production",
  "quality_review",
  "delivery_preparation",
  "earnings_audit"
]);

export function shouldAllowExternalProcessing(jobPayload, consentRows) {
  // Persistent assistant switches do not replace the separate per-job external-processing consent.
  if (jobPayload?.allowExternalProcessing !== true) return false;
  const grants = new Map(
    (Array.isArray(consentRows) ? consentRows : [])
      .filter((row) => row && typeof row.assistant_id === "string")
      .map((row) => [row.assistant_id, row.granted === true])
  );
  return REQUIRED_ASSISTANT_CONSENTS.every((assistantId) => grants.get(assistantId) === true);
}
