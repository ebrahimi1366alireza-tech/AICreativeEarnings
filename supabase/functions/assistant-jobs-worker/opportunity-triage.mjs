/**
 * Evidence-first opportunity triage for crypto and fiat payout routes.
 * This deterministic rules engine never verifies external claims or grants eligibility.
 */
const COMMON_EVIDENCE_FIELDS = ["country","citizenship","sanctions","kyc","phoneVerification","payout","minimum","fee","entryCost"];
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
    const ipLiteral = hostname.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
    const localHost = hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.endsWith(".internal") ||
      hostname === "metadata.google.internal" || hostname === "metadata";
    return url.protocol === "https:" && Boolean(hostname) && !url.username && !url.password &&
      !ipLiteral && !localHost;
  } catch { return false; }
}
function classifyPayout(value) {
  const payout = String(value || "").trim().toLowerCase();
  if (isUnknown(payout)) return "unknown";
  if (/(fiat|bank|paypal|visa|mastercard|card|wire|transfer|wise|payoneer|بانک|بانکی|کارت|پی.?پال|فیات)/i.test(payout)) return "fiat";
  if (/(crypto|رمزارز|usdt|usdc|bitcoin|\bbtc\b|\beth\b|solana|tron|base|token|توکن|کیف پول)/i.test(payout)) return "crypto";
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
 * Unknown details are always review_required. Sanctions claims remain review_required until
 * server-fetched content is independently verified; caller-provided URLs and quotes are not proof.
 * Mandatory entry costs and explicit identity-document restrictions retain their existing gates.
 */
export function assessOpportunity(input = {}) {
  const hardReject = [];
  if (input.countryCheck === "کشور مسدود است") hardReject.push("کشور محل اقامت طبق مدرک ثبت‌شده مسدود است.");
  if (input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته نمی‌شود") hardReject.push("تابعیت ایرانی طبق مدرک ثبت‌شده پذیرفته نمی‌شود.");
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
  if (hardReject.length) return {score:0,decision:"رد خودکار",status:"ineligible",catalogDisposition:"exclude_confirmed_ineligible",reason:hardReject.join(" "),missingEvidence:[],unverifiedEvidenceFields:[],scoreBasis:"intake_completeness_only",evidenceVerification:"not_verified",payoutType:classifyPayout(input.payout)};
  const payoutType = classifyPayout(input.payout);
  const routeEvidenceFields = payoutType === "crypto" ? CRYPTO_EVIDENCE_FIELDS : FIAT_EVIDENCE_FIELDS;
  const requiredEvidenceFields = [...COMMON_EVIDENCE_FIELDS,...routeEvidenceFields];
  const values = {
    country: ["مجاز بودن کشور تأیید شده","country allowed","residence country accepted","eligible","allowed","supported"].includes(String(input.countryCheck || "").trim().toLowerCase()),
    citizenship: input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته می‌شود",
    // A human attestation is not independent verification; it only unlocks the separate user-approval checkpoint.
    sanctions: input.humanVerifiedEligibility === true && isHttpsUrl(input.evidenceByField?.sanctions || ""),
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
  const unverifiedEvidenceFields = requiredEvidenceFields.filter(field =>
    values[field] && isHttpsUrl(input.evidenceByField?.[field] || "")
  );
  const sourceIsSecure = isHttpsUrl(input.sourceUrl || "");
  const providedCount = requiredEvidenceFields.length - missingEvidence.length;
  const score = Math.round((providedCount / requiredEvidenceFields.length) * 90 + (sourceIsSecure ? 10 : 0));
  if (missingEvidence.length || !sourceIsSecure) {
    const missing = [...missingEvidence];
    if (!sourceIsSecure) missing.push("source");
    return {score:Math.min(score,79),decision:"نیازمند بررسی مستند",status:"review_required",catalogDisposition:"retain_for_review",visibilityLabel:"احراز هویت یا صلاحیت نامشخص؛ نیازمند بررسی",reason:"اطلاعات یا سند رسمی برای شروط کشور محل اقامت، تابعیت، تحریم‌ها، KYC، تلفن، هزینه و مسیر پرداخت کامل نیست. این فرصت در فهرست باقی می‌ماند؛ اطلاعات نامشخص به معنی رد یا تأیید صلاحیت نیست.",missingEvidence:missing,unverifiedEvidenceFields,scoreBasis:"intake_completeness_only",evidenceVerification:"not_verified",payoutType};
  }
  if (input.humanVerifiedEligibility === true) {
    return {score:90,decision:"آماده تأیید صریح سفارش توسط کاربر",status:"ready_for_user_approval",catalogDisposition:"retain_for_review",visibilityLabel:"آماده تأیید سفارش توسط کاربر",reason:"کاربر اعلام کرده محتوای منابع رسمی مربوط به کشور محل اقامت، تابعیت، تحریم‌ها، KYC، تلفن، پرداخت، کارمزد و نبود هزینه اجباری را بررسی کرده است. این اعلام، راستی‌آزمایی مستقل سیستم نیست؛ پذیرش سفارش همچنان به تأیید جداگانه نیاز دارد.",missingEvidence:[],unverifiedEvidenceFields,scoreBasis:"intake_completeness_only",evidenceVerification:"user_confirmed_not_independently_verified",payoutType};
  }
  return {score:79,decision:"نیازمند راستی‌آزمایی انسانی لینک‌ها",status:"review_required",catalogDisposition:"retain_for_review",visibilityLabel:"احراز هویت یا صلاحیت نامشخص؛ نیازمند بررسی",reason:"لینک‌های HTTPS ثبت شده‌اند، اما محتوای صفحات و ارتباط آن‌ها با هر شرط هنوز مستقل بررسی نشده است. این فرصت در فهرست باقی می‌ماند و آماده اقدام نیست.",missingEvidence:["content_verification"],unverifiedEvidenceFields,scoreBasis:"intake_completeness_only",evidenceVerification:"not_verified",payoutType};
}
export const opportunityEvidenceFields = ALL_EVIDENCE_FIELDS;
