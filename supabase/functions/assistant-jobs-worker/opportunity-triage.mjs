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
const UNKNOWN_VALUES = new Set(["","نامشخص","هنوز بررسی نشده","بررسی نشده","unknown","نامعلوم","هنوز تأیید نشده","هنوز تایید نشده"]);
function hasMandatoryEntryCost(value) {
  const evidence = String(value || "").trim().toLowerCase()
    .replace(/بدون هزینه ثبت.?نام\s*\/\s*اشتراک،?\s*سپرده\s*(?:یا|و)\s*خرید اجباری/gi, " ")
    .replace(/بدون هزینه ثبت.?نام(?:\s*\/\s*اشتراک)?/gi, " ")
    .replace(/بدون\s+(?:سپرده|خرید اجباری|اشتراک|هزینه فعال.?سازی)/gi, " ")
    .replace(/no mandatory deposit or subscription/gi, " ")
    .replace(/no deposit or subscription required/gi, " ")
    .replace(/no\s+(?:mandatory\s+)?deposit/gi, " ")
    .replace(/no subscription required/gi, " ")
    .replace(/no registration fee/gi, " ")
    .replace(/no activation fee/gi, " ")
    .replace(/free to join/gi, " ");
  const english = /\b(?:mandatory|required|must pay)\b.{0,50}\b(?:deposit|purchase|activation fee|subscription|registration fee)\b|\b(?:deposit|purchase|activation fee|subscription fee|registration fee)\b.{0,50}\b(?:required|mandatory|must pay)\b/i;
  const persian = /(?:هزینه ثبت.?نام|هزینه فعال.?سازی|اشتراک|سپرده|خرید).{0,40}(?:اجباری|الزامی|باید پرداخت|نیاز به پرداخت|لازم است|دارد)|(?:اجباری|الزامی).{0,40}(?:هزینه ثبت.?نام|هزینه فعال.?سازی|اشتراک|سپرده|خرید)/i;
  return english.test(evidence) || persian.test(evidence);
}
function isHttpsUrl(value) {
  try {
    const url = new URL(value), hostname = url.hostname.toLowerCase();
    return url.protocol === "https:" && Boolean(hostname) && !url.username && !url.password && hostname !== "localhost" && !hostname.endsWith(".localhost") && hostname !== "127.0.0.1" && hostname !== "0.0.0.0" && hostname !== "[::1]";
  } catch { return false; }
}
function isUnknown(value) {
  const text = String(value || "").trim().toLowerCase();
  return UNKNOWN_VALUES.has(text) || /^(روش پرداخت|مسیر برداشت).*(نامشخص|تأیید نشده|تایید نشده)/i.test(text);
}
function classifyPayout(value) {
  const payout = String(value || "").trim().toLowerCase();
  if (isUnknown(payout)) return "unknown";
  const hasFiat = /(fiat|bank|paypal|visa|mastercard|card|wire|transfer|wise|payoneer|بانک|بانکی|کارت|پی.?پال|فیات)/i.test(payout);
  const hasCrypto = /(crypto|رمزارز|usdt|usdc|bitcoin|\bbtc\b|\beth\b|solana|tron|base|token|توکن|کیف پول)/i.test(payout);
  if (hasFiat && hasCrypto) return "multiple";
  if (hasCrypto) return "crypto";
  if (hasFiat) return "fiat";
}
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
export function assessOpportunity(input) {
  const hardReject = [];
  if (input.countryCheck === "کشور مسدود است") hardReject.push("کشور محل اقامت در منبع بررسی‌شده مسدود است.");
  if (input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته نمی‌شود") hardReject.push("تابعیت ایرانی طبق مدرک ثبت‌شده پذیرفته نمی‌شود.");
  const kycText = String(input.kyc || "").toLowerCase();
  if (/(residence permit|residency card|local tax|tax identification|tax id|local bank statement|non-iranian|foreign passport|foreign national id|کارت اقامت|اجازه اقامت|اقامت محلی|مدرک مالیاتی|شناسه مالیاتی|صورت.?حساب بانکی محلی|پاسپورت غیرایرانی|مدرک هویتی کشور دیگر)/i.test(kycText)) hardReject.push("احراز هویت به مدرک غیرایرانی، مجوز اقامت محلی، شناسه مالیاتی محلی یا صورت‌حساب بانکی محلی نیاز دارد که در اطلاعات فعلی قابل ارائه نیست.");
  if (hasMandatoryEntryCost(input.deposit)) hardReject.push("هزینه ورود، اشتراک اجباری، سپرده یا خرید اجباری با سیاست پروژه سازگار نیست.");
  const payoutType = classifyPayout(input.payout);
  if (hardReject.length) return {score:0,decision:"رد خودکار",status:"ineligible",reason:hardReject.join(" "),missingEvidence:[],evidenceVerification:"not_verified",payoutType};
  const needsCryptoRoute = payoutType === "crypto" || payoutType === "multiple";
  const needsFiatRoute = payoutType === "fiat" || payoutType === "multiple";
  const routeEvidenceFields = payoutType === "crypto" ? CRYPTO_EVIDENCE_FIELDS
    : payoutType === "fiat" ? FIAT_EVIDENCE_FIELDS
    : payoutType === "multiple" ? [...CRYPTO_EVIDENCE_FIELDS, ...FIAT_EVIDENCE_FIELDS] : [];
  const requiredEvidenceFields = [...COMMON_EVIDENCE_FIELDS,...routeEvidenceFields];
  const values = {
    country: input.countryCheck === "مجاز بودن کشور تأیید شده",
    citizenship: input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته می‌شود",
    kyc: !isUnknown(input.kyc),
    payout: payoutType !== "unknown",
    minimum: !isUnknown(input.minimum),
    fee: !isUnknown(input.fee),
    entryCost: input.deposit === "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری",
    asset: !needsCryptoRoute || !isUnknown(input.paymentAsset),
    network: !needsCryptoRoute || !isUnknown(input.network),
    provider: !needsFiatRoute || !isUnknown(input.payoutProvider),
    withdrawalRoute: !needsFiatRoute || !isUnknown(input.withdrawalRoute)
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
