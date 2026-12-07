/**
 * Evidence quality gate for platform reviews.
 * This module validates evidence structure; it does not browse or verify source claims.
 */
const REQUIRED_FIELDS = [
  "platformCategory", "nationality", "residenceCountry", "ipCountry",
  "passportIssuingCountry", "passportAcceptance", "ipAcceptance", "residenceAcceptance", "signupRequirements",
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
    facts.passportAcceptance?.evidence?.status === "confirmed" &&
    /^(rejected|not_accepted|blocked)$/i.test(String(facts.passportAcceptance?.value || "")) &&
    /iranian passport|passport.*iran|پاسپورت ایرانی|مدرک هویتی ایرانی/i.test(String(facts.passportAcceptance?.evidence?.quote || ""));
  const explicitNationalityRejection =
    facts.nationality?.evidence?.status === "confirmed" &&
    /^(rejected|not_accepted|blocked)$/i.test(String(facts.nationality?.value || "")) &&
    /iranian nationals|nationals of iran|اتباع ایران|شهروندان ایرانی/i.test(String(facts.nationality?.evidence?.quote || ""));
  const blockedIpOrResidence = ["ipAcceptance", "residenceAcceptance"]
    .some(k => facts[k]?.evidence?.status === "confirmed" &&
      /^(blocked|not_allowed|prohibited)$/i.test(String(facts[k]?.value || "")) &&
      /armenia|armenian|ارمنستان/i.test(String(facts[k]?.evidence?.quote || "")));
