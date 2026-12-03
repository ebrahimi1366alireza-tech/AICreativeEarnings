/**
 * Evidence-first, currency-neutral opportunity triage.
 * This is a deterministic review helper, not an AI model or an eligibility guarantee.
 * @typedef {Record<string, string>} EvidenceMap
 * @typedef {{sourceUrl?:string,countryCheck?:string,citizenshipAcceptance?:string,payout?:string,deposit?:string,paymentAsset?:string,network?:string,minimum?:string,fee?:string,kyc?:string,stream?:string,evidenceByField?:EvidenceMap,payoutProvider?:string,withdrawalRoute?:string}} OpportunityInput
 */
const COMMON_EVIDENCE_FIELDS = ["country","citizenship","kyc","payout","minimum","fee","entryCost"];
const CRYPTO_EVIDENCE_FIELDS = ["asset","network"];
const FIAT_EVIDENCE_FIELDS = ["provider","withdrawalRoute"];
const ALL_EVIDENCE_FIELDS = [...COMMON_EVIDENCE_FIELDS,...CRYPTO_EVIDENCE_FIELDS,...FIAT_EVIDENCE_FIELDS];
const UNKNOWN_VALUES = new Set(["","نامشخص","هنوز بررسی نشده","بررسی نشده","unknown"]);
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
  if (UNKNOWN_VALUES.has(payout)) return "unknown";
  if (/(fiat|bank|paypal|visa|mastercard|card|wire|transfer|wise|payoneer|بانک|بانکی|کارت|پی.?پال|فیات)/i.test(payout)) return "fiat";
  if (/(crypto|رمزارز|usdt|usdc|bitcoin|\bbtc\b|\beth\b|solana|tron|base|token|توکن)/i.test(payout)) return "crypto";
  return "other";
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
 * Crypto-only payout review: only crypto payout routes are accepted for now.
 * POLICY: Unknown KYC, citizenship acceptance, country/residency, or payout facts MUST remain
 * visible as review_required. Unknown is never a rejection. Only an explicit, documented
 * hard restriction (or mandatory entry cost) may produce ineligible. Evidence links are not
 * independently verified, so even complete records remain subject to human review.
 */
export function assessOpportunity(input) {
  const hardReject = [];
  if (input.countryCheck === "کشور مسدود است") hardReject.push("کشور محل اقامت در منبع بررسی‌شده مسدود است.");
  if (input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته نمی‌شود") hardReject.push("تابعیت ایرانی طبق مدرک ثبت‌شده پذیرفته نمی‌شود.");
  const kycText = String(input.kyc || "").toLowerCase();
  if (/(proof of address|utility bill|residence permit|residency card|local tax|tax identification|tax id|local bank statement|non-iranian|foreign passport|foreign national id|مدرک آدرس|گواهی آدرس|قبض خدمات|کارت اقامت|اجازه اقامت|اقامت محلی|مدرک مالیاتی|شناسه مالیاتی|صورت.?حساب بانکی محلی|پاسپورت غیرایرانی|مدرک هویتی کشور دیگر)/i.test(kycText)) hardReject.push("احراز هویت به مدرک غیرایرانی یا مدرک محلیِ غیرقابل‌ارائه نیاز دارد.");

  if (["سپرده یا خرید اجباری دارد","هزینه ثبت‌نام یا اشتراک اجباری دارد"].includes(input.deposit || "")) hardReject.push("هزینه ورود، اشتراک اجباری، سپرده یا خرید اجباری با سیاست پروژه سازگار نیست.");
  const payoutType = classifyPayout(input.payout);
  if (payoutType === "fiat" || payoutType === "other") hardReject.push("روش پرداخت اعلام‌شده کریپتو نیست؛ فعلاً فقط پرداخت کریپتویی پذیرفته می‌شود.");
  if (hardReject.length) return {score:0,decision:"رد خودکار",status:"ineligible",reason:hardReject.join(" "),missingEvidence:[],evidenceVerification:"not_verified",payoutType};
  const routeEvidenceFields = payoutType === "crypto" ? CRYPTO_EVIDENCE_FIELDS : FIAT_EVIDENCE_FIELDS;
  const requiredEvidenceFields = [...COMMON_EVIDENCE_FIELDS,...routeEvidenceFields];
  const values = {
    country: input.countryCheck === "مجاز بودن کشور تأیید شده",
    citizenship: input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته می‌شود",
    kyc: !UNKNOWN_VALUES.has(String(input.kyc || "").trim()),
    payout: payoutType !== "unknown",
    minimum: !UNKNOWN_VALUES.has(String(input.minimum || "").trim()),
    fee: !UNKNOWN_VALUES.has(String(input.fee || "").trim()),
    entryCost: input.deposit === "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    asset: payoutType !== "crypto" || !UNKNOWN_VALUES.has(String(input.paymentAsset || "").trim()),
    network: payoutType !== "crypto" || !UNKNOWN_VALUES.has(String(input.network || "").trim()),
    provider: payoutType === "crypto" || !UNKNOWN_VALUES.has(String(input.payoutProvider || "").trim()),
    withdrawalRoute: payoutType === "crypto" || !UNKNOWN_VALUES.has(String(input.withdrawalRoute || "").trim())
  };
  const missingEvidence = requiredEvidenceFields.filter(field => !values[field] || !isHttpsUrl(input.evidenceByField?.[field] || ""));
  const sourceIsSecure = isHttpsUrl(input.sourceUrl || "");
  const verifiedCount = requiredEvidenceFields.length - missingEvidence.length;
  const score = Math.round((verifiedCount / requiredEvidenceFields.length) * 90 + (sourceIsSecure ? 10 : 0));
  if (missingEvidence.length || !sourceIsSecure) {
    const missing = [...missingEvidence];
    if (!sourceIsSecure) missing.push("source");
    return {score:Math.min(score,79),decision:"نیازمند بررسی مستند",status:"review_required",reason:"اطلاعات یا سند رسمی برای همه شروط متناسب با روش پرداخت کامل نیست. هیچ فرصت ناقصی واجد شرایط یا تأییدشده محسوب نمی‌شود.",missingEvidence:missing,evidenceVerification:"not_verified",payoutType};
  }
  return {score:79,decision:"نیازمند راستی‌آزمایی انسانی لینک‌ها",status:"review_required",reason:"برای همه شروط متناسب با روش پرداخت لینک HTTPS ثبت شده، اما محتوای لینک‌ها، رسمی‌بودن منبع و ارتباط هر صفحه با شرط مربوطه هنوز بررسی نشده است. تا زمان راستی‌آزمایی محتوای شواهد، این فرصت نمی‌تواند آماده تأیید نهایی یا واجد شرایط تلقی شود.",missingEvidence:["content_verification"],evidenceVerification:"not_verified",payoutType};
}
export const opportunityEvidenceFields = ALL_EVIDENCE_FIELDS;
