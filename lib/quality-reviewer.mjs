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

const PRODUCT_DESCRIPTION_PATTERN = /(?:\bproduct\s+(?:description|copy|listing)\b|\bservice\s+description\b|توضیحات\s+محصول|شرح\s+محصول|معرفی\s+محصول|متن\s+تبلیغاتی\s+محصول|توضیحات\s+خدمات)/iu;
const SHORT_FORM_REQUEST_PATTERN = /(?:\b(?:short|concise|brief)\s+(?:product\s+)?(?:description|copy|text|response|answer|caption|post|sentence)\b|\b(?:one|single)\s+sentence\b|\b(?:tagline|headline|caption|meta description|subject line)\b)/iu;
const PRODUCT_CLAIM_RULES = [
  ["جنس و متریال", /(?:\bstainless\s+steel\b|\balumin(?:um|ium)\b|\bmetal\b|\bglass\b|\bwood(?:en)?\b|\bsilicone\b|\bplastic\b|\bceramic\b|\bbrass\b|\bcopper\b|\bacrylic\b|\bbamboo\b|\bleather\b|\bcotton\b|\bwool\b|استیل|فولاد|آلومینیوم|فلز|شیشه|چوب|سیلیکون|پلاستیک|سرامیک|برنج|مس|اکریلیک|بامبو|چرم|پنبه|پشم)/iu],
  ["ظرفیت، ابعاد و مشخصات عددی", /(?:\b\d+(?:[.,]\d+)?\s?(?:ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|cm|mm|m|inch(?:es)?|inches|w|kw|v|mah|gb|kg|g|oz|°c|°f)\b|\b(?:capacity|dimensions?|weight|volume|wattage|voltage)\b|ظرفیت|گنجایش|ابعاد|وزن|حجم|وات|ولت|میلی\s*لیتر|سانتی\s*متر|درجه)/iu],
  ["عملکرد و مقاومت", /(?:\b(?:waterproof|water\s*resistant|leakproof|spillproof|shatterproof|heat\s*resistant|insulated|temperature\s+retention|keeps?\s+(?:hot|cold)|battery\s+life|lumens?|brightness|energy\s*efficient|noise\s*cancel(?:ling|ing))\b|ضد\s*آب|مقاوم\s+در\s+برابر\s+آب|ضد\s*نشت|ضد\s*ضربه|مقاوم\s+به\s+حرارت|عایق|حفظ\s+دما|نگهداری\s+گرما|نگهداری\s+سرما|عمر\s+باتری|روشنایی|کم\s*مصرف)/iu],
  ["گواهی و استاندارد", /(?:\b(?:certified|certification|FDA|CE\s+certified|FCC|ISO\s*\d*|RoHS|UL\s+listed|BPA[- ]free)\b|دارای\s+گواهی|گواهی\s+استاندارد|استاندارد\s+CE|استاندارد\s+ایزو|فاقد\s+BPA)/iu],
  ["ضمانت و گارانتی", /(?:\b(?:warranty|guarantee|guaranteed|lifetime\s+coverage)\b|گارانتی|ضمانت|تضمین\s+بازگشت)/iu],
  ["سلامت، ایمنی و محیط زیست", /(?:\b(?:eco[- ]friendly|sustainable|recyclable|biodegradable|non[- ]toxic|food[- ]safe|antimicrobial|antibacterial|hypoallergenic|child[- ]safe|safe\s+for\s+children)\b|دوستدار\s+محیط\s+زیست|قابل\s+بازیافت|تجزیه\s+پذیر|غیر\s*سمی|مناسب\s+تماس\s+با\s+غذا|ضد\s*باکتری|ضد\s*میکروب|ضد\s*حساسیت|ایمن\s+برای\s+کودک)/iu]
];

function findUnsupportedProductClaims(brief, content) {
  if (!PRODUCT_DESCRIPTION_PATTERN.test(String(brief || ""))) return [];
  return PRODUCT_CLAIM_RULES
    .filter(([, pattern]) => pattern.test(String(content || "")) && !pattern.test(String(brief || "")))
    .map(([label]) => label);
}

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
  const artifactParagraphs = artifactContent.split(/\n\s*\n/).map(paragraph => paragraph.replace(/\s+/g, " ").trim()).filter(Boolean);
  const normalizeRepeatedText = value => value.normalize("NFKC").toLocaleLowerCase().replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
  const normalizedLines = artifactLines.map(normalizeRepeatedText);
  const normalizedParagraphs = artifactParagraphs.map(normalizeRepeatedText);
  const repeatedLines = normalizedLines.filter((line, index) => normalizedLines.indexOf(line) !== index);
  const repeatedParagraphs = normalizedParagraphs.filter((paragraph, index) => normalizedParagraphs.indexOf(paragraph) !== index);
  const placeholders = artifactContent.match(/\[(?:نام|تاریخ|لینک|منبع|توضیح|نام مشتری|insert|placeholder|todo)[^\]]*\]|\b(?:TODO|TBD|Lorem ipsum)\b/gi) || [];
  const unsupportedCitationMarkers = artifactContent.match(/(?:\[منبع\s*\d+\]|\(منبع:\s*[^)]+\)|https?:\/\/[^\s)]+)/gi) || [];
  const unsupportedProductClaims = findUnsupportedProductClaims(input.brief, artifactContent);
  const artifactIssues = [];
  const conciseOutputRequested = SHORT_FORM_REQUEST_PATTERN.test(String(input.brief || "") + "\\n" + String(input.format || ""));
  if (artifactContent && artifactContent.split(/\s+/).filter(Boolean).length < 80 && !conciseOutputRequested) artifactIssues.push("متن خروجی برای ارزیابی اولیه بسیار کوتاه است.");
  if (placeholders.length) artifactIssues.push("جای‌نگهدار یا عبارت تکمیل‌نشده در متن باقی مانده است.");
  if (repeatedLines.length || repeatedParagraphs.length) artifactIssues.push("خط یا بند تکراری در متن دیده می‌شود.");
  if (unsupportedProductClaims.length) artifactIssues.push("ادعای محصول بدون پشتوانه در بریف دیده شد: " + unsupportedProductClaims.join("، ") + ". این موارد باید حذف یا با اطلاعات تأییدشده تکمیل شوند.");
  const artifactInspection = {
    performed: Boolean(artifactContent),
    method: "deterministic_text_screening",
    wordCount: artifactContent ? artifactContent.split(/\s+/).filter(Boolean).length : 0,
    characterCount: artifactContent.length,
    placeholderCount: placeholders.length,
    repeatedLineCount: repeatedLines.length,
    repeatedParagraphCount: repeatedParagraphs.length,
    unsupportedProductClaimCount: unsupportedProductClaims.length,
    unsupportedProductClaims,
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
      "غربال متن، طول، جای‌نگهدار، تکرار و چند دسته ادعای متداول محصول را بررسی می‌کند؛ صحت معنایی و factual کامل یا منابع مستقلاً تأیید نمی‌شوند.",
      "فایل تصویر، ویدئو و صوت تحلیل نمی‌شود و همچنان به بازبینی انسانی نیاز دارد.",
      "تیک‌زدن معیارها اظهار کاربر است و مدرک مستقل یا تأیید خودکار محسوب نمی‌شود.",
      "ارسال به مشتری، انتشار عمومی و پذیرش قرارداد همچنان نیازمند تأیید صریح کاربر است."
    ]
  };
}
