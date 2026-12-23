const REQUIRED_CHECKS = [
  ["briefMatch", "محتوا با شرح سفارش و پیام اصلی تطبیق دارد"],
  ["formatMatch", "قالب، ابعاد، مدت و حجم فایل با سفارش سازگار است"],
  ["languageReviewed", "زبان، املا، زیرنویس و خوانایی بازبینی شده‌اند"],
  ["technicalReviewed", "کیفیت فنی خروجی در اندازه و دستگاه مقصد بررسی شده است"],
  ["originalityReviewed", "اصالت محتوا و نبود کپی‌برداری غیرمجاز بررسی شده است"],
  ["rightsDocumented", "منابع، مالکیت و مجوز استفاده تجاری مستند شده‌اند"],
  ["platformRulesChecked", "قوانین پلتفرم مقصد و محدودیت‌های انتشار بررسی شده‌اند"]
];
const RIGHTS = new Set(["confirmed_owned", "licensed", "client_permission", "unknown", "prohibited"]);

/**
 * Deterministic quality gate. It evaluates user-attested checklist data, not media bytes.
 * @param {{brief:string, deliverable:string, format?:string, rightsStatus?:string, rightsEvidenceReference?:string, checks?:Record<string, boolean>, revisionLimit?:string, reviewerNotes?:string}} input
 */
export function reviewCreativeDeliverable(input) {
  const missing = [];
  if (!String(input.brief || "").trim()) missing.push("brief");
  if (!String(input.deliverable || "").trim()) missing.push("deliverable");
  const rightsStatus = RIGHTS.has(input.rightsStatus) ? input.rightsStatus : "unknown";
  const checks = input.checks && typeof input.checks === "object" ? input.checks : {};
  const unchecked = REQUIRED_CHECKS.filter(([key]) => checks[key] !== true).map(([key, label]) => ({ key, label }));
  const hardBlock = rightsStatus === "prohibited";
  const rightsUnclear = rightsStatus === "unknown";
  const rightsEvidenceReference = String(input.rightsEvidenceReference || "").trim();
  const rightsEvidenceMissing = rightsUnclear || !rightsEvidenceReference;
  const artifactContent = String(input.artifactContent || "").trim();
  const artifactLines = artifactContent.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const artifactWords = artifactContent ? artifactContent.split(/\s+/).filter(Boolean) : [];
  const placeholders = artifactContent.match(/\[(?:نام|تاریخ|لینک|منبع|توضیح|نام مشتری|insert|placeholder|todo)[^\]]*\]|\b(?:TODO|TBD|Lorem ipsum)\b/gi) || [];
  const repeatedLines = artifactLines.filter((line, index) => artifactLines.indexOf(line) !== index);
  const unsupportedCitationMarkers = artifactContent.match(/(?:\[منبع\s*\d+\]|\(منبع:\s*[^)]+\)|https?:\/\/[^\s)]+)/gi) || [];
  const artifactIssues = [];
  if (artifactContent && artifactWords.length < 80) artifactIssues.push("متن خروجی برای ارزیابی اولیه بسیار کوتاه است.");
  if (placeholders.length) artifactIssues.push("جای‌نگهدار یا عبارت تکمیل‌نشده در متن باقی مانده است.");
  if (repeatedLines.length) artifactIssues.push("خطوط تکراری در متن دیده می‌شود.");
  const artifactInspection = {
    performed: Boolean(artifactContent),
    method: "deterministic_text_screening",
    wordCount: artifactWords.length,
    characterCount: artifactContent.length,
    placeholderCount: placeholders.length,
    repeatedLineCount: repeatedLines.length,
    citationOrLinkCount: unsupportedCitationMarkers.length,
    citationVerification: "not_verified",
    issues: artifactIssues,
    status: !artifactContent ? "not_provided" : artifactIssues.length ? "revision_required" : "screening_passed_human_review_required"
  };
  let status = "review_required";
  let decision = "نیازمند بررسی انسانی";
  if (hardBlock) {
    status = "blocked";
    decision = "تحویل مسدود است";
  } else if (missing.length || unchecked.length || rightsUnclear || artifactIssues.length) {
    status = "revision_required";
    decision = "نیازمند تکمیل و اصلاح";
  } else {
    status = "ready_for_human_review";
    decision = "آماده بازبینی نهایی انسانی";
  }
  return {
    status,
    decision,
    score: hardBlock ? 0 : Math.min(100, Math.max(0, Math.round(((REQUIRED_CHECKS.length - unchecked.length) / REQUIRED_CHECKS.length) * 85) + (rightsEvidenceMissing ? 0 : 15) - (missing.length * 10) - (artifactIssues.length * 10))),
    missing,
    unchecked,
    rightsStatus,
    rightsEvidenceMissing,
    rightsEvidenceReferenceProvided: Boolean(rightsEvidenceReference),
    rightsEvidenceVerification: "not_verified",
    artifactInspection,
    format: String(input.format || "").trim(),
    revisionLimit: String(input.revisionLimit || "").trim(),
    reviewerNotes: String(input.reviewerNotes || "").trim(),
    checksAreUserAttested: true,
    mediaInspectionPerformed: false,
    reason: hardBlock
      ? "استفاده یا تحویل تجاری طبق وضعیت حقوق ثبت‌شده ممنوع است؛ تا رفع قانونی این مانع، فایل نباید ارسال شود."
      : rightsUnclear
        ? "مرجع مستند حقوق محتوا ثبت نشده یا وضعیت آن نامشخص است. تا ثبت مرجع مدرک مالکیت/مجوز و بررسی انسانی آن، تحویل تجاری مجاز نیست."
        : unchecked.length || missing.length || artifactIssues.length
          ? (artifactIssues.length ? artifactIssues.join(" ") : "یک یا چند معیار کنترل کیفیت یا اطلاعات سفارش تکمیل نشده است. موارد باز را اصلاح و دوباره بررسی کن.")
          : "چک‌لیست بر اساس اعلام کاربر تکمیل شده است. این نتیجه تأیید کیفیت واقعی فایل نیست؛ بازبینی مستقل فایل و تأیید نهایی کاربر همچنان لازم است.",
    limitations: [
      "فقط متنِ الصاق‌شده با قواعد ابتدایی طول، جای‌نگهدار و تکرار غربال می‌شود؛ صحت factual، منابع و کیفیت معنایی مستقلاً تأیید نمی‌شوند.",
      "فایل تصویر، ویدئو و صوت تحلیل نمی‌شود و همچنان به بازبینی انسانی نیاز دارد.",
      "تیک‌زدن معیارها اظهار کاربر است و مدرک مستقل یا تأیید خودکار محسوب نمی‌شود.",
      "ارسال به مشتری، انتشار عمومی و پذیرش قرارداد همچنان نیازمند تأیید صریح کاربر است."
    ]
  };
}
