const FIELD_PATTERNS = {
  citizenship: /\b(?:citizenship|nationality|residents?|residency|supported countries|eligible countries|country of residence|restricted countries|prohibited countries|iran|iranian|armenia|armenian)\b/i,
  sanctions: /\b(?:sanctions?|sanctioned|ofac|prohibited countries|restricted jurisdictions)\b/i,
  kyc: /\b(?:kyc|identity verification|identity document|passport|government[- ]issued id|proof of address|verification documents)\b/i,
  phoneVerification: /\b(?:phone verification|mobile verification|phone number|mobile number|sms verification|otp|country code)\b/i,
  payout: /\b(?:payout methods?|payment methods?|withdrawal process|withdrawal methods?|withdrawals? (?:are )?(?:processed|available|supported)|withdraw(?:al)? to|payments? (?:are )?made in|paid in|pays? in|payment processing)\b/i,
  minimum: /\b(?:minimum withdrawal|minimum payout|minimum payment|withdrawal threshold|payout threshold|min(?:imum)?\.?\s+(?:withdrawal|payout|payment))\b/i,
  fee: /\b(?:fees?|commission|processing charge|withdrawal charge|transaction fee|service fee|deposit fee|payment processing fee)\b/i,
  entryCost: /\b(?:deposit required|no deposit|registration fee|no registration fee|subscription fee|no subscription fee|upfront|purchase required|mandatory purchase|paid membership)\b/i,
  asset: /\b(?:supported assets?|supported tokens?|usdt|usdc|bitcoin|btc|ethereum|eth|stablecoins?)\b/i,
  network: /\b(?:blockchain|supported networks?|erc[- ]?20|trc[- ]?20|polygon network|base network|solana network|tron network)\b/i,
  provider: /\b(?:paypal|payoneer|wise|bank transfer|payment provider|payment processor|payout provider)\b/i,
  withdrawalRoute: /\b(?:withdrawal method|withdraw to|withdrawal route|cash out|bank account|external wallet|wallet address)\b/i
};

const REQUIRED_FIELDS = Object.keys(FIELD_PATTERNS);

function normalizedHost(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function sameOfficialDomain(sourceUrl, candidateUrl) {
  const officialHost = normalizedHost(sourceUrl);
  const candidateHost = normalizedHost(candidateUrl);
  return Boolean(officialHost && candidateHost &&
    (candidateHost === officialHost || candidateHost.endsWith("." + officialHost)));
}

function isOfficialPolicyPage(value) {
  try {
    const url = new URL(String(value || ""));
    const path = url.pathname.toLowerCase();
    if (/\/(?:jobs?|vacancies|tasks?|projects?|freelance)(?:\/|$)/i.test(path)) return false;
    return /(?:terms|conditions|faq|help|support|policy|legal|fees?|payments?|withdrawals?|payout|kyc|verification|identity|countries?|citizenship|wallet|pricing|minimum|threshold|cost|deposit|registration)/i.test(path);
  } catch {
    return false;
  }
}

function classifySourceUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" || url.username || url.password) return "invalid";
    const path = url.pathname.replace(/\/+$/, "").toLowerCase() || "/";
    const directoryPaths = new Set(["/", "/vacancies", "/jobs", "/opportunities", "/tasks", "/projects", "/freelance", "/work"]);
    return directoryPaths.has(path) ? "directory_listing" : "individual_listing_or_detail";
  } catch {
    return "invalid";
  }
}

function extractRelevantExcerpt(content, pattern) {
  const chunks = String(content || "")
    .replace(/\r/g, "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map(value => value.trim().replace(/^[-*#>\s]+/, ""))
    .filter(value => value.length >= 12 && value.length <= 1_200);
  const match = chunks.find(value => pattern.test(value));
  return match ? match.slice(0, 280) : "";
}

/**
 * Finds field-relevant excerpts only on the platform's own HTTPS domain.
 * This is evidence discovery, never independent verification or an eligibility decision.
 */
export function auditOpportunityEvidence({ sourceUrl = "", sources = [] } = {}) {
  const sourceType = classifySourceUrl(sourceUrl);
  const fields = REQUIRED_FIELDS.map(field => {
    const candidates = (Array.isArray(sources) ? sources : [])
      .filter(source => source?.evidenceField === field || !source?.evidenceField);
    if (!candidates.length) return { field, status: "not_provided", sourceUrl: null, quote: null };
    const official = candidates.filter(source => sameOfficialDomain(sourceUrl, source.url));
    if (!official.length) return { field, status: "source_not_official", sourceUrl: null, quote: null };
    const policyPages = official.filter(source => isOfficialPolicyPage(source.url));
    if (!policyPages.length) return { field, status: "no_policy_source", sourceUrl: official[0].url, quote: null };
    const fetched = policyPages.filter(source => source.fetchStatus === "fetched");
    if (!fetched.length) {
      const status = policyPages.some(source => source.fetchStatus === "fetch_failed")
        ? "fetch_failed"
        : "snippet_only";
      return { field, status, sourceUrl: policyPages[0].url, quote: null };
    }
    for (const source of fetched) {
      const quote = extractRelevantExcerpt(source.content, FIELD_PATTERNS[field]);
      if (quote) {
        return { field, status: "excerpt_found_needs_human_review", sourceUrl: source.url, quote };
      }
    }
    return { field, status: "no_relevant_excerpt", sourceUrl: fetched[0].url, quote: null };
  });
  const found = fields.filter(item => item.status === "excerpt_found_needs_human_review").length;
  return {
    sourceType,
    requiresSpecificListing: sourceType === "directory_listing",
    verificationStatus: "evidence_discovered_not_verified",
    independentlyVerified: false,
    fieldEvidenceFound: found,
    fieldEvidenceMissing: fields.filter(item => item.status !== "excerpt_found_needs_human_review").map(item => item.field),
    fields
  };
}
