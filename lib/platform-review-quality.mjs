/**
 * Evidence quality gate for platform reviews.
 * This module validates evidence structure; it does not browse or verify source claims.
 */
const REQUIRED_FIELDS = [
  "platformCategory", "nationality", "residenceCountry", "ipCountry",
  "passportIssuingCountry", "passportAcceptance", "signupRequirements",
  "workAccess", "kycStage", "phoneVerification", "internalWallet",
  "cryptoAssets", "networks", "minimumWithdrawal", "platformFee",
  "networkFee", "directExternalWallet", "mandatoryDeposit",
  "mandatorySubscription", "withdrawalUnlockFee", "payoutEvidence"
];
const VALID_STATUS = new Set(["confirmed", "contradicted", "unknown"]);
const VALID_SOURCE = new Set(["official", "community_report", "onchain_explorer"]);
const VALID_KYC_STAGE = new Set(["none", "signup", "before_work", "withdrawal", "threshold", "risk_review", "unknown"]);
const clean = (v) => typeof v === "string" ? v.trim() : "";
const https = (v) => {
  try { const u = new URL(v); return u.protocol === "https:" && !!u.hostname && !u.username && !u.password; }
  catch { return false; }
};

function validEvidence(item) {
  return item && VALID_STATUS.has(item.status) && VALID_SOURCE.has(item.sourceType) &&
    https(item.sourceUrl) && clean(item.checkedAt) && clean(item.scope) &&
    clean(item.quote) && ["high", "medium", "low"].includes(item.confidence);
}

/**
 * Each fact is {value, evidence:{status,sourceType,sourceUrl,checkedAt,scope,quote,confidence}}.
 * Payout evidence must be an on-chain TXID with explorer URL OR two detailed firsthand reports.
 */
export function assessPlatformReview(record = {}) {
  const missing = [];
  const invalid = [];
  const facts = record.facts && typeof record.facts === "object" ? record.facts : {};
  for (const field of REQUIRED_FIELDS) {
    const fact = facts[field];
    if (!fact || fact.value === undefined || fact.value === null || !validEvidence(fact.evidence)) {
      missing.push(field);
    } else if (fact.evidence.status === "unknown") {
      missing.push(field);
    } else if (fact.evidence.status === "confirmed" && !clean(String(fact.value))) {
      invalid.push(field);
    }
  }

  const explicitPassportRejection =
    facts.passportAcceptance?.evidence?.status === "contradicted" &&
    /iran/i.test(String(facts.passportAcceptance?.value || "")) &&
    /passport|iranian|ایرانی|پاسپورت/i.test(String(facts.passportAcceptance?.evidence?.quote || ""));
  const explicitNationalityRejection =
    facts.nationality?.evidence?.status === "contradicted" &&
    /iran/i.test(String(facts.nationality?.value || "")) &&
    /iranian nationals|nationals of iran|اتباع ایران|شهروندان ایرانی/i.test(String(facts.nationality?.evidence?.quote || ""));
  const mandatoryCost = ["mandatoryDeposit", "mandatorySubscription", "withdrawalUnlockFee"]
    .some(k => facts[k]?.evidence?.status === "confirmed" && facts[k]?.value === true);
  const blockedIpOrResidence = ["ipCountry", "residenceCountry"]
    .some(k => facts[k]?.evidence?.status === "contradicted" && facts[k]?.value === "Armenia" &&
      /access|resident|residence|ip|location|ارمنستان/i.test(String(facts[k]?.evidence?.scope || "")));

  const payout = facts.payoutEvidence?.value || {};
  const txidProof = clean(payout.txid) && https(payout.explorerUrl);
  const reports = Array.isArray(payout.firsthandReports) ? payout.firsthandReports.filter(r =>
    clean(r.date) && clean(r.asset) && clean(r.amount) && https(r.sourceUrl) && clean(r.description)
  ) : [];
  const payoutProofValid = txidProof || reports.length >= 2;

  const hardRejectReasons = [];
  if (explicitPassportRejection) hardRejectReasons.push("explicit_iranian_passport_rejection");
  if (explicitNationalityRejection) hardRejectReasons.push("explicit_iranian_nationality_rejection");
  if (mandatoryCost) hardRejectReasons.push("mandatory_upfront_or_withdrawal_unlock_cost");
  if (blockedIpOrResidence) hardRejectReasons.push("explicit_armenia_ip_or_residence_block");

  if (hardRejectReasons.length) {
    return { status: "ineligible", hardRejectReasons, missingEvidence: missing, invalidEvidence: invalid, payoutProofValid, eligibleCandidate: false };
  }
  if (!payoutProofValid) missing.push("independent_payout_proof");
  if (missing.length || invalid.length) {
    return { status: "review_required", hardRejectReasons: [], missingEvidence: [...new Set(missing)], invalidEvidence: invalid, payoutProofValid, eligibleCandidate: false };
  }
  return { status: "eligible_candidate", hardRejectReasons: [], missingEvidence: [], invalidEvidence: [], payoutProofValid: true, eligibleCandidate: true,
    note: "Candidate only. Final approval still requires human review of source scope and current account-specific access." };
}

export const platformReviewRequiredFields = REQUIRED_FIELDS;
