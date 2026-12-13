/**
 * Evidence quality gate for platform reviews.
 * This module validates evidence structure; it does not browse or verify source claims.
 */
const REQUIRED_FIELDS = [
  "platformCategory", "nationality", "passportIssuingCountry", "passportAcceptance", "sanctionsScreening", "signupRequirements",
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
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
};

function validEvidence(item) {
  return !!item && VALID_STATUS.has(item.status) && VALID_SOURCE.has(item.sourceType) &&
    https(item.sourceUrl) && clean(item.checkedAt) && clean(item.scope) &&
    clean(item.quote) && ["high", "medium", "low"].includes(item.confidence);
}

function validReport(report) {
  return !!report && clean(report.date) && clean(report.asset) &&
    Number.isFinite(Number(report.amount)) && Number(report.amount) > 0 &&
    https(report.sourceUrl) && clean(report.description);
}

function hasIndependentPayoutProof(fact) {
  if (!fact || fact.evidence?.status !== "confirmed") return false;
  const value = fact.value && typeof fact.value === "object" ? fact.value : {};
  const txidProof = clean(value.txid) && https(value.explorerUrl);
  const reports = Array.isArray(value.firsthandReports) ? value.firsthandReports : [];
  const validReports = reports.filter(validReport);
  const distinctSources = new Set(validReports.map((report) => report.sourceUrl));
  const communityProof = validReports.length >= 2 && distinctSources.size >= 2 &&
    fact.evidence.sourceType === "community_report";
  return !!txidProof || communityProof;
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
      continue;
    }
    if (fact.evidence.status === "unknown") {
      missing.push(field);
      continue;
    }
    if (fact.evidence.status === "confirmed" &&
        typeof fact.value === "string" && !clean(fact.value)) {
      invalid.push(field);
    }
  }

  if (facts.kycStage?.evidence?.status === "confirmed" &&
      !VALID_KYC_STAGE.has(String(facts.kycStage.value))) {
    invalid.push("kycStage");
  }

  if (facts.sanctionsScreening?.evidence?.status === "confirmed" &&
      !["iranian_nationality", "iranian_passport", "payout"].includes(String(facts.sanctionsScreening?.evidence?.scope || "").toLowerCase())) {
    invalid.push("sanctionsScreening");
  }

  const explicitPassportRejection =
    facts.passportAcceptance?.evidence?.status === "confirmed" &&
    /^(rejected|not_accepted|blocked)$/i.test(String(facts.passportAcceptance?.value || "")) &&
    /iranian passport|passport.*iran|پاسپورت ایرانی|مدرک هویتی ایرانی/i.test(String(facts.passportAcceptance?.evidence?.quote || ""));
  const explicitNationalityRejection =
    facts.nationality?.evidence?.status === "confirmed" &&
    /^(rejected|not_accepted|blocked)$/i.test(String(facts.nationality?.value || "")) &&
    /iranian nationals|nationals of iran|اتباع ایران|شهروندان ایرانی/i.test(String(facts.nationality?.evidence?.quote || ""));


  const sanctionsQuote = String(facts.sanctionsScreening?.evidence?.quote || "");
  const sanctionsScope = String(facts.sanctionsScreening?.evidence?.scope || "");
  const explicitSanctionsProhibition =
    facts.sanctionsScreening?.evidence?.status === "confirmed" &&
    /^(blocked|prohibited|not_allowed)$/i.test(String(facts.sanctionsScreening?.value || "")) &&
    /iranian|iran|ایران|ایرانی/i.test(sanctionsQuote) &&
    /(nationality|passport|payout|financial|اتباع|پاسپورت|پرداخت)/i.test(sanctionsScope + " " + sanctionsQuote);

  const mandatoryCost = ["mandatoryDeposit", "mandatorySubscription", "withdrawalUnlockFee"]
    .some((key) => facts[key]?.evidence?.status === "confirmed" &&
      (facts[key]?.value === true || /^(yes|true|required|mandatory)$/i.test(String(facts[key]?.value || ""))));

  const payoutProofValid = hasIndependentPayoutProof(facts.payoutEvidence);
  if (!payoutProofValid && !missing.includes("independent_payout_proof")) {
    missing.push("independent_payout_proof");
  }

  const hardStop = explicitPassportRejection || explicitNationalityRejection || explicitSanctionsProhibition || mandatoryCost;
  const status = hardStop ? "ineligible" :
    (missing.length || invalid.length ? "review_required" : "eligible_candidate");

  return {
    status,
    eligibleCandidate: status === "eligible_candidate",
    payoutProofValid,
    missingEvidence: [...new Set(missing)],
    invalidEvidence: [...new Set(invalid)],
    hardStops: {
      explicitPassportRejection,
      explicitNationalityRejection,
      explicitSanctionsProhibition,
      mandatoryCost
    }
  };
}
