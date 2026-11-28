/**
 * Builds a copy-ready production prompt from the user's brief.
 * This is prompt preparation only: it does not call a model or create media.
 */
const TYPE_LABELS = {
  image: "تصویر و طراحی گرافیک",
  video: "ویدئو و موشن",
  audio: "صوت و موسیقی",
  text: "متن و مقاله"
};

export function buildProductionPrompt(input = {}) {
  const type = TYPE_LABELS[String(input.contentType || "")] || "محتوای دیجیتال";
  const fields = [
    ["خدمت/محصول", input.product],
    ["مخاطب هدف", input.audience],
    ["پیام اصلی", input.message],
    ["پلتفرم مقصد", input.platform],
    ["مشخصات فنی", input.specifications],
    ["دارایی‌های موجود", input.existingAssets]
  ].filter(([, value]) => String(value || "").trim());
  const requirements = fields.map(([label, value]) => `- ${label}: ${String(value).trim()}`).join("\n");
  const rights = input.rights === "owned" ? "دارایی‌های اعلام‌شده متعلق به سفارش‌دهنده‌اند؛ مدرک مالکیت باید ثبت شود."
    : input.rights === "licensed" ? "فقط دارایی‌های دارای مجوز معتبر و مستند استفاده شوند."
    : input.rights === "client_supplied" ? "از دارایی مشتری فقط در محدوده اجازه مکتوب مشتری استفاده شود."
    : "وضعیت حقوق نامشخص است؛ از استفاده تجاری از دارایی‌های ثالث خودداری و پیش از تحویل مجوزها را بررسی کن.";
  return {
    contentType: String(input.contentType || "unknown"),
    prompt: [
      `تهیه پیش‌نویس حرفه‌ای برای تولید ${type}.`,
      "ابتدا نیازمندی‌ها را خلاصه کن؛ سپس خروجی پیشنهادی، مراحل تولید، معیارهای پذیرش و موارد نیازمند تأیید را ارائه بده.",
      requirements,
      `کنترل حقوق: ${rights}`,
      "هیچ ادعای تأیید مجوز، رایگان‌بودن ابزار، تولید فایل، ارسال به مشتری یا تکمیل سفارش نکن مگر واقعاً انجام و مستند شده باشد.",
      "اگر اطلاعاتی کم است، آن را صریحاً فهرست کن و حدس نزن."
    ].join("\n\n"),
    generationPerformed: false,
    modelCallPerformed: false,
    requiredHumanApproval: true
  };
}
