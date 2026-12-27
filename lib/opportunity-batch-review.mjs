import { assessOpportunity, parseOpportunityEvidence } from "./opportunity-triage.mjs";

export function opportunityDedupeKey(item = {}) {
  const url = String(item.proofUrl || item.sourceUrl || "").trim().toLowerCase();
  if (url) {
    try { const parsed = new URL(url); parsed.hash = ""; parsed.search = ""; return parsed.toString().replace(/\/$/, ""); } catch { /* fall through */ }
  }
  return [item.platform || "", item.title || ""].map(value => String(value).trim().toLowerCase().replace(/\s+/g, " ")).join("::");
}

export function reviewSingleOpportunity(item = {}, duplicateOf = "") {
  const evidenceByField = item.evidenceByField && typeof item.evidenceByField === "object"
    ? item.evidenceByField
    : parseOpportunityEvidence(item.evidenceText || "");
  const result = assessOpportunity({
    sourceUrl: item.proofUrl || item.sourceUrl,
    countryCheck: item.countryCheck || "هنوز بررسی نشده",
    citizenshipAcceptance: item.citizenshipAcceptance || "نامشخص",
    passportAcceptance: item.passportAcceptance,
    identityDocumentAcceptance: item.identityDocumentAcceptance,
    sanctionsStatus: item.sanctionsStatus || "unknown",
    sanctionsScope: item.sanctionsScope || "",
    sanctionsEvidenceOfficial: item.sanctionsEvidenceOfficial === true,
    sanctionsEvidenceQuote: item.sanctionsEvidenceQuote || "",
    payout: item.payout || "نامشخص",
    payoutProvider: item.payoutProvider || "نامشخص",
    withdrawalRoute: item.withdrawalRoute || "نامشخص",
    deposit: item.deposit || "هنوز بررسی نشده",
    paymentAsset: item.paymentAsset || "نامشخص",
    network: item.network || "نامشخص",
    minimum: item.minimum || "نامشخص",
    fee: item.fee || "نامشخص",
    kyc: item.kyc || "نامشخص",
    phoneVerification: item.phoneVerification || "نامشخص",
    evidenceByField
  });
  return {
    ...item,
    triageStatus: result.status,
    triageScore: result.score,
    triageDecision: result.decision,
    triageReason: result.reason,
    missingEvidence: result.missingEvidence,
    payoutType: result.payoutType,
    evidenceVerification: result.evidenceVerification,
    duplicateOf: duplicateOf || undefined,
    duplicateReview: duplicateOf ? "احتمال تکراری؛ برای حذف یا ادغام نیازمند تأیید انسانی" : undefined,
    reviewedAt: new Date().toISOString(),
    reviewVersion: 3
  };
}

export function summarizeOpportunityReviews(items = []) {
  return items.reduce((summary, item) => {
    summary.total += 1;
    if (item.triageStatus === "ineligible") summary.ineligible += 1;
    else if (item.triageStatus === "review_required") summary.reviewRequired += 1;
    else if (item.triageStatus === "eligible") summary.eligible += 1;
    if (item.duplicateOf) summary.possibleDuplicates += 1;
    return summary;
  }, { total: 0, eligible: 0, ineligible: 0, reviewRequired: 0, possibleDuplicates: 0 });
}
