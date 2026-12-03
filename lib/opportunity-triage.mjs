/**
 * Evidence-first, currency-neutral opportunity triage.
 * This is a deterministic review helper, not an AI model or an eligibility guarantee.
 * @typedef {Record<string, string>} EvidenceMap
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
  if (/(fiat|bank|paypal|visa|mastercard|card|wire|transfer|wise|payoneer|بانک|بانکی|کارت|پی.?پال|فیات|gift.?card|کارت هدیه)/i.test(payout)) return "fiat";
  if (/(crypto|رمزارز|usdt|usdc|bitcoin|\bbtc\b|\beth\b|solana|tron|base|token|توکن)/i.test(payout)) return "crypto";
  return "other";
}

function isIranianPassportExplicitlyRejected(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return false;
  const rejectedAfter = /(?:not accepted|not supported|not eligible|not permitted|not allowed|rejected|unsupported|cannot be used|پذیرفته نمی‌شود|پذیرفته نیست|مورد قبول نیست|قبول نمی‌شود|قبول نمی‌کنیم|پذیرش ندارد)/i;
  const rejectedBefore = /(?:do not accept|don't accept|does not accept|doesn't accept|cannot accept|can't accept|نمی‌پذیریم|قبول نمی‌کنیم)/i;
  const iranian = /(?:iranian|iran|ایرانی|ایران)/i;
  const passport = /(?:passport|پاسپورت|گذرنامه)/i;
  const fromIran = /(?:from|issued by|issued in|of)\s+(?:iran|ایران)/i;

  return (
    /(?:iranian|iran|ایرانی|ایران).{0,25}(?:passport|پاسپورت|گذرنامه).{0,40}(?:not accepted|not supported|not eligible|not permitted|not allowed|rejected|unsupported|cannot be used|پذیرفته نمی‌شود|پذیرفته نیست|مورد قبول نیست|قبول نمی‌شود|قبول نمی‌کنیم|پذیرش ندارد)/i.test(text) ||
    /(?:passport|پاسپورت|گذرنامه).{0,25}(?:iranian|iran|ایرانی|ایران).{0,40}(?:not accepted|not supported|not eligible|not permitted|not allowed|rejected|unsupported|cannot be used|پذیرفته نمی‌شود|پذیرفته نیست|مورد قبول نیست|قبول نمی‌شود|قبول نمی‌کنیم|پذیرش ندارد)/i.test(text) ||
    (rejectedBefore.test(text) && (
      /(?:do not accept|don't accept|does not accept|doesn't accept|cannot accept|can't accept|نمی‌پذیریم|قبول نمی‌کنیم).{0,10}(?:iranian|iran|ایرانی|ایران).{0,20}(?:passport|پاسپورت|گذرنامه)/i.test(text) ||
      /(?:do not accept|don't accept|does not accept|doesn't accept|cannot accept|can't accept|نمی‌پذیریم|قبول نمی‌کنیم).{0,10}(?:passport|پاسپورت|گذرنامه).{0,30}(?:from|issued by|issued in|of)\s+(?:iran|ایران)/i.test(text)
    )) ||
    (rejectedAfter.test(text) && iranian.test(text) && passport.test(text) && fromIran.test(text))
  );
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
 * Currency-neutral review: no fiat or crypto rail is preferred.
 * Unknown eligibility or payout facts remain unresolved; evidence links are not independently verified.
 * humanVerifiedEligibility is a user's explicit confirmation that they checked the linked source content.
 */
export function assessOpportunity(input = {}) {
  const hardReject = [];
  if (input.countryCheck === "کشور مسدود است") hardReject.push("کشور محل اقامت در منبع بررسی‌شده مسدود است.");
  if (input.citizenshipAcceptance === "تابعیت ایرانی پذیرفته نمی‌شود") hardReject.push("تابعیت ایرانی طبق مدرک ثبت‌شده پذیرفته نمی‌شود.");
  if (isIranianPassportExplicitlyRejected(input.citizenshipAcceptance) ||
      isIranianPassportExplicitlyRejected(input.kyc) ||
      isIranianPassportExplicitlyRejected(input.evidenceText)) {
    hardReject.push("پاسپورت ایرانی طبق متن ثبت‌شده پذیرفته نمی‌شود.");
  }
  if (["سپرده یا خرید اجباری دارد","هزینه ثبت‌نام یا اشتراک اجباری دارد"].includes(input.deposit || "")) {
    hardReject.push("هزینه ورود، اشتراک اجباری، سپرده یا خرید اجباری با سیاست پروژه سازگار نیست.");
  }
  const payoutType = classifyPayout(input.payout);
  if (hardReject.length) {
    return {score:0,decision:"رد خودکار",status:"ineligible",reason:hardReject.join(" "),missingEvidence:[],evidenceVerification:"not_verified",payoutType};
  }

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

  if (input.humanVerifiedEligibility === true) {
    return {
      score:90,
      decision:"آماده تأیید صریح سفارش توسط کاربر",
      status:"ready_for_user_approval",
      reason:"همه فیلدهای لازم و لینک‌های HTTPS ثبت شده‌اند و کاربر صریحاً تأیید کرده محتوای مدارک رسمی، پذیرش پاسپورت، کشور محل اقامت، KYC، پرداخت و نبود هزینه اجباری را بررسی کرده است. پذیرش سفارش و شروع تولید همچنان به تأیید جداگانه کاربر نیاز دارد.",
      missingEvidence:[],
      evidenceVerification:"user_confirmed",
      payoutType
    };
  }

  return {
    score:79,
    decision:"نیازمند راستی‌آزمایی انسانی لینک‌ها",
    status:"review_required",
    reason:"برای همه شروط لینک HTTPS ثبت شده، اما محتوای لینک‌ها هنوز توسط کاربر بررسی و تأیید نشده است. تا آن زمان فرصت نباید وارد تولید، تحویل یا دفتر درآمد شود.",
    missingEvidence:["content_verification"],
    evidenceVerification:"not_verified",
    payoutType
  };
}

export const opportunityEvidenceFields = ALL_EVIDENCE_FIELDS;
