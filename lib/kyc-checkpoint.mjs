const KYC_ACTIONS = new Set(["passport_upload_or_scan", "face_liveness", "kyc_identity_details", "kyc_address_proof"]);

function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return null;
    if (url.hash || /(?:^|\/)(?:session|token|auth|challenge)\/[A-Za-z0-9_-]{16,}(?:\/|$)/i.test(url.pathname) || [...url.searchParams.keys()].some(key => /token|session|auth|code|otp|secret|signature|ticket|jwt|api.?key/i.test(key))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function inferKycAction(requirement) {
  const value = String(requirement || "").trim().toLowerCase();
  if (!value || /^(unknown|none|no kyc|نامشخص|بدون kyc|بدون احراز هویت)$/i.test(value)) return null;
  const passport = /passport|identity document|id card|document|پاسپورت|گذرنامه|مدرک هویتی|مدرک شناسایی/.test(value);
  const face = /face|selfie|liveness|biometric|چهره|سلفی|زنده.?سنجی|زیست.?سنجی/.test(value);
  const address = /address|proof of address|residence proof|آدرس|مدرک آدرس|اثبات اقامت/.test(value);
  const generic = /kyc|identity|verification|احراز هویت|تأیید هویت/.test(value);
  if (address && !passport && !face) return "kyc_address_proof";
  if (passport && face) return "kyc_identity_details";
  if (passport) return "passport_upload_or_scan";
  if (face) return "face_liveness";
  if (generic) return "kyc_identity_details";
  return null;
}

export function buildKycCheckpoint({ requirement, providerUrl, evidenceUrl, platform, eligibilityReviewed }) {
  const actionType = inferKycAction(requirement);
  if (!actionType || !KYC_ACTIONS.has(actionType)) {
    return { ok: false, error: "نوع مدرک یا مرحله KYC مشخص نیست؛ شرایط رسمی را وارد کن." };
  }
  if (eligibilityReviewed !== true) {
    return { ok: false, error: "ابتدا منبع رسمی پذیرش تابعیت و کشور محل اقامت را بررسی و تأیید کن." };
  }
  const safeProviderUrl = safeHttpsUrl(providerUrl);
  const safeEvidenceUrl = safeHttpsUrl(evidenceUrl);
  if (!safeProviderUrl || !safeEvidenceUrl) {
    return { ok: false, error: "لینک رسمی صفحه انجام KYC و لینک رسمی شرایط پذیرش هر دو باید HTTPS معتبر باشند." };
  }
  const name = String(platform || "").trim().slice(0, 120) || "پلتفرم مقصد";
  const labels = {
    passport_upload_or_scan: "بارگذاری پاسپورت",
    face_liveness: "احراز چهره و زنده‌سنجی",
    kyc_identity_details: "تکمیل KYC و احراز هویت",
    kyc_address_proof: "ارائه مدرک آدرس"
  };
  return {
    ok: true,
    checkpoint: {
      actionType,
      title: `${name} · ${labels[actionType]}`,
      description: "منبع رسمی پذیرش تابعیت و کشور محل اقامت پیش از ایجاد این مرحله توسط کاربر بررسی شده است. مدرک، تصویر چهره، زنده‌سنجی، رمز و OTP را فقط در صفحه امن خود پلتفرم وارد کن؛ اپ هیچ تصویر یا داده زیست‌سنجی دریافت یا ذخیره نمی‌کند. زدن «انجام شد» فقط اعلام کاربر است و تأیید رسمی پلتفرم محسوب نمی‌شود.",
      providerUrl: safeProviderUrl,
      eligibilityReviewed: true,
      eligibilityEvidenceUrl: safeEvidenceUrl,
      platform: name
    }
  };
}
