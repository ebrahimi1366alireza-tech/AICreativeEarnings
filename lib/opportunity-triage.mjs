/**
 * Evidence-first opportunity triage for crypto and fiat payout routes.
 * This deterministic rules engine never verifies external claims or grants eligibility.
 */
const COMMON_EVIDENCE_FIELDS = ["citizenship","sanctions","kyc","phoneVerification","payout","minimum","fee","entryCost"];
const CRYPTO_EVIDENCE_FIELDS = ["asset","network"];
const FIAT_EVIDENCE_FIELDS = ["provider","withdrawalRoute"];
const ALL_EVIDENCE_FIELDS = [...COMMON_EVIDENCE_FIELDS,...CRYPTO_EVIDENCE_FIELDS,...FIAT_EVIDENCE_FIELDS];
const UNKNOWN_VALUES = new Set(["","نامشخص","هنوز بررسی نشده","بررسی نشده","unknown","نامعلوم","هنوز تأیید نشده","هنوز تایید نشده"]);
function isUnknown(value) {
  const text = String(value || "").trim().toLowerCase();
  return UNKNOWN_VALUES.has(text) || /^(روش پرداخت|مسیر برداشت).*(نامشخص|تأیید نشده|تایید نشده)/i.test(text);
}
function isHttpsUrl(value) {
  try {
    const url = new URL(value), hostname = url.hostname.toLowerCase();
    return url.protocol === "https:" && Boolean(hostname) && !url.username && !url.password &&
      hostname !== "localhost" && !hostname.endsWith(".localhost") && hostname !== "127.0.0.1" &&
      hostname !== "0.0.0.0" && hostname !== "[::1]";
  } catch { return false; }
}
function classifyPayout(value) {
  const payout = String(value || "").trim().toLowerCase();
  if (isUnknown(payout)) return "unknown";
  if (/(fiat|bank|paypal|visa|mastercard|card|wire|transfer|wise|payoneer|بانک|بانکی|کارت|پی.?پال|فیات)/i.test(payout)) return "fiat";
  if (/(crypto|رمزارز|usdt|usdc|bitcoin|\bbtc\b|\beth\b|solana|tron|base|token|توکن|کیف پول)/i.test(payout)) return "crypto";
  return "other";
}

const OFFICIAL_SANCTIONS_DOMAINS = Object.freeze([
  "ofac.treasury.gov",
  "home.treasury.gov",
  "eur-lex.europa.eu",
  "finance.ec.europa.eu",
  "consilium.europa.eu",
  "gov.uk",
  "un.org",
  "dfat.gov.au",
  "international.gc.ca",
  "mfat.govt.nz",
  "mofa.go.jp",
  "admin.ch"
]);
function isOfficialSanctionsEvidenceUrl(value) {
  if (!isHttpsUrl(value)) return false;
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return OFFICIAL_SANCTIONS_DOMAINS.some(domain => hostname === domain || hostname.endsWith("." + domain));
  } catch { return false; }
}

/** Parse one evidence URL per line using "field=https://..." format. */
export function parseOpportunityEvidence(raw) {
  const result = {};
  for (const line of String(raw || "").split(/\r?\n/)) {
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const canonicalField = ALL_EVIDENCE_FIELDS.find(candidate => candidate.toLowerCase() === field);
    const url = line.slice(separator + 1).trim();
    if (canonicalField && isHttpsUrl(url)) result[canonicalField] = url;
  }
  return result;
}
/**
 * Unknown details are always review_required. Only explicit documented restrictions
 * and mandatory entry costs can be marked ineligible. Fiat and crypto are equal routes.
 */
export function assessOpportunity(input = {}) {
  const hardReject = [];
  if (input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته نمی‌شود") hardReject.push("تابعیت ایرانی طبق مدرک ثبت‌شده پذیرفته نمی‌شود.");
  if (input.sanctionsStatus === "applicable sanctions prohibition confirmed" &&
      ["iranian_nationality", "iranian_passport", "payout"].includes(String(input.sanctionsScope || "")) &&
      input.sanctionsEvidenceOfficial === true &&
      isOfficialSanctionsEvidenceUrl(input.evidenceByField?.sanctions || "") &&
      /iran|iranian|ایران|ایرانی/i.test(String(input.sanctionsEvidenceQuote || ""))) {
    hardReject.push("منبع رسمی، محدودیت تحریمی قابل‌اعمال بر تابعیت، پاسپورت یا مسیر پرداخت را تأیید می‌کند.");
  }
  const kycText = String(input.kyc || "").toLowerCase();
  const identityText = [
    input.passportAcceptance,
    input.identityDocumentAcceptance,
    input.citizenshipAcceptance,
    input.kyc
  ].map(value => typeof value === "string" ? value : JSON.stringify(value || {})).join(" ").toLowerCase();
  const explicitIranianDocumentBan =
    /(?:iranian|iran|ایرانی|ایران).{0,45}(?:passport|identity document|national id|id document|پاسپورت|مدرک هویتی|کارت ملی).{0,45}(?:not accepted|not allowed|prohibited|rejected|unsupported|ممنوع|پذیرفته نمی‌شود|قبول نمی‌شود|پذیرفته نیست)|(?:passport|identity document|national id|پاسپورت|مدرک هویتی).{0,45}(?:issued in iran|from iran|صادرشده از ایران|ایرانی).{0,45}(?:not accepted|not allowed|prohibited|rejected|ممنوع|پذیرفته نمی‌شود|قبول نمی‌شود)/i.test(identityText);
  const explicitNonIranianPassportRequirement =
    /(?:non[- ]iranian passport|پاسپورت غیرایرانی).{0,35}(?:required|must provide|mandatory|الزامی|باید ارائه)/i.test(kycText);
  if (explicitIranianDocumentBan || explicitNonIranianPassportRequirement ||
      input.passportAcceptance?.status === "rejected" && input.passportAcceptance?.country === "Iran" ||
      input.identityDocumentAcceptance?.status === "rejected" && (input.identityDocumentAcceptance?.issuingCountry === "Iran" || input.identityDocumentAcceptance?.country === "Iran")) {
    hardReject.push("پلتفرم صراحتاً پاسپورت یا مدرک هویتی ایرانی را نمی‌پذیرد.");
  }
  if (["سپرده یا خرید اجباری دارد","هزینه ثبت‌نام یا اشتراک اجباری دارد"].includes(input.deposit || "")) hardReject.push("هزینه ورود، اشتراک اجباری، سپرده یا خرید اجباری با سیاست پروژه سازگار نیست.");
  if (hardReject.length) return {score:0,decision:"رد خودکار",status:"ineligible",reason:hardReject.join(" "),missingEvidence:[],evidenceVerification:"not_verified",payoutType:classifyPayout(input.payout)};
  const payoutType = classifyPayout(input.payout);
  const routeEvidenceFields = payoutType === "crypto" ? CRYPTO_EVIDENCE_FIELDS : FIAT_EVIDENCE_FIELDS;
  const requiredEvidenceFields = [...COMMON_EVIDENCE_FIELDS,...routeEvidenceFields];
  const values = {
    citizenship: input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته می‌شود",
    sanctions: input.sanctionsStatus === "no applicable sanctions restriction" && ["iranian_nationality", "iranian_passport", "payout"].includes(String(input.sanctionsScope || "")) && input.sanctionsEvidenceOfficial === true && isOfficialSanctionsEvidenceUrl(input.evidenceByField?.sanctions || "") && /iran|iranian|ایران|ایرانی/i.test(String(input.sanctionsEvidenceQuote || "")),
    kyc: !isUnknown(input.kyc),
    phoneVerification: ["شماره تلفن لازم نیست","شماره تلفن لازم است؛ شماره ارمنستان پذیرفته می‌شود"].includes(input.phoneVerification),
    payout: payoutType !== "unknown",
    minimum: !isUnknown(input.minimum),
    fee: !isUnknown(input.fee),
    entryCost: input.deposit === "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    asset: payoutType !== "crypto" || !isUnknown(input.paymentAsset),
    network: payoutType !== "crypto" || !isUnknown(input.network),
    provider: payoutType === "crypto" || !isUnknown(input.payoutProvider),
    withdrawalRoute: payoutType === "crypto" || !isUnknown(input.withdrawalRoute)
  };
  const missingEvidence = requiredEvidenceFields.filter(field => !values[field] || !isHttpsUrl(input.evidenceByField?.[field] || ""));
  const sourceIsSecure = isHttpsUrl(input.sourceUrl || "");
  const verifiedCount = requiredEvidenceFields.length - missingEvidence.length;
  const score = Math.round((verifiedCount / requiredEvidenceFields.length) * 90 + (sourceIsSecure ? 10 : 0));
  if (missingEvidence.length || !sourceIsSecure) {
    const missing = [...missingEvidence];
    if (!sourceIsSecure) missing.push("source");
    return {score:Math.min(score,79),decision:"نیازمند بررسی مستند",status:"review_required",reason:"اطلاعات یا سند رسمی برای شروط تابعیت، تحریم‌ها، KYC، تلفن، هزینه و مسیر پرداخت کامل نیست. این فرصت حذف یا واجد شرایط فرض نشده است. محتوای صفحات و ارتباط آن‌ها با هر شرط هنوز مستقل بررسی نشده است.",missingEvidence:missing,evidenceVerification:"not_verified",payoutType};
  }
  return {score:79,decision:"نیازمند راستی‌آزمایی انسانی لینک‌ها",status:"review_required",reason:"لینک‌های HTTPS ثبت شده‌اند، اما محتوای صفحات، رسمی‌بودن منبع و ارتباط آن‌ها با هر شرط هنوز مستقل بررسی نشده است.",missingEvidence:["content_verification"],evidenceVerification:"not_verified",payoutType};
}
export const opportunityEvidenceFields = ALL_EVIDENCE_FIELDS;
