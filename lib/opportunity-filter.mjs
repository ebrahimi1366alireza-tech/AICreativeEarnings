const DISALLOWED_TASK_PATTERNS = [
  /\b(?:install|download)\s+(?:(?:a|the|this|any|our)\s+)?(?:mobile\s+)?games?\b/i,\n  /\b(?:play|test)\s+(?:a\s+)?games?\s+(?:for|to earn)\b/i,
  /\b(?:install|download)\s+(?:(?:a|the|this|any|our)\s+)?(?:mobile\s+)?(?:apps?|applications?)\b/i,
  /\b(?:app-only|mobile-app-only)\s+(?:testing|tasks?)\b/i,
  /\b(?:test|testing)\s+(?:(?:a|the|this|our)\s+)?mobile\s+apps?\s+(?:to earn|for rewards|as a task)\b/i,
  /(?:نصب|دانلود)\s+(?:اجباری\s+)?(?:اپلیکیشن|اپ|برنامه|بازی)(?:\s|$)/i,
  /(?:تست|آزمایش)\s+(?:اجباری\s+)?(?:بازی|اپلیکیشن موبایل|اپ موبایل)(?:\s|$)/i,
  /(?:فقط|صرفاً)\s+(?:از طریق|با)\s+(?:اپلیکیشن|اپ|برنامه)\b/i,
  /\bfake\s+(?:likes?|followers?|reviews?|votes?)\b/i,
  /\bpaid\s+(?:likes?|followers?)\b/i,
  /\b(?:fake\s+)?(?:likes?|followers?|reviews?|votes?)\b.*\b(?:buy|sell|paid|fake|manipulat(?:e|ion))\b/i,
  /\b(?:buy|purchase|sell)\s+(?:fake\s+)?(?:likes?|followers?|reviews?|votes?)\b/i,
  /\b(?:vote|engagement)\s+manipulation\b/i,
  /\b(?:pay|deposit)\s+(?:an?\s+)?(?:upfront\s+)?(?:fee|deposit|bond|stake)\b/i,
  /\b(?:mandatory|required)\s+(?:paid\s+)?(?:subscription|membership|deposit|bond|stake)\b/i,
  /\bfee\s+to\s+unlock\s+(?:tasks?|withdrawals?)\b/i,
  /\b(?:pay|send|transfer)\s+(?:money|funds|crypto|tokens?)\s+(?:first|before|in advance)\b/i,
  /\b(?:deposit|stake|bond)\s+(?:is\s+)?(?:required|mandatory|needed)\b/i,
  /\b(?:required|mandatory)\s+(?:initial|upfront\s+)?(?:deposit|stake|bond)\b/i,
  /\b(?:subscription|membership)\s+(?:fee\s+)?(?:is\s+)?(?:required|mandatory)\b/i,
  /\b(?:must|need to|have to)\s+(?:pay|deposit|stake)\b/i,
  /\bdeposit\b.{0,100}\b(?:before starting|before you start|to start|upfront)\b/i,
  /(?:پرداخت|واریز)\s+(?:هزینه|کارمزد|ودیعه|بیعانه|سپرده|مبلغ)\s+(?:قبل از شروع|برای شروع|ابتدا|از قبل)/i,
  /(?:ودیعه|بیعانه|سپرده|هزینه عضویت|اشتراک پولی)\s+(?:اجباری|الزامی|ضروری)/i,
  /(?:پرداخت|واریز)\s+(?:ابتدایی|اولیه|از قبل)\s+(?:الزامی|اجباری)/i,
  /(?:پرداخت هزینه|واریز وجه)\s+برای\s+(?:فعال‌سازی|بازکردن|آزادسازی)\s+(?:تسک|وظیفه|برداشت)/i
];

export function isDisallowedOpportunity(value = "") {
  const text = String(value);
  const lower = text.toLowerCase();
  const browserGameWithoutInstall = /\b(?:browser[- ]based game|web[- ]based game|play(?:ing)? in (?:the )?browser|no download(?: required)?|without installing)\b|بازی(?:‌| )?(?:مرورگری|تحت وب)|بدون نیاز به نصب/i.test(text);
  const mandatoryGameInstall = /\b(?:must|required|need to|have to)\s+(?:install|download)\b|نصب (?:اجباری|الزامی)|نیاز (?:اجباری|الزامی) به نصب/i.test(text);
  const browserGameExemption = browserGameWithoutInstall && !mandatoryGameInstall;
  const installOrAppTask =\n    !browserGameExemption &&\n    (lower.includes("install") || lower.includes("download")) &&\n    (lower.includes("app") || lower.includes("application") || lower.includes("game"));
  const appOnlyTask =
    (lower.includes("app-only") || lower.includes("mobile-app-only") ||
      lower.includes("test mobile app") || lower.includes("testing mobile app")) &&
    (lower.includes("task") || lower.includes("reward") || lower.includes("earn"));
  const persianInstallTask =
    !browserGameExemption &&
    (text.includes("نصب") || text.includes("دانلود")) &&
    (text.includes("اپلیکیشن") || text.includes("اپ ") || text.includes("برنامه") || text.includes("بازی"));
  const persianPaidAppTask =
    (text.includes("فقط از طریق اپلیکیشن") || text.includes("فقط با اپلیکیشن") ||
      text.includes("تست بازی موبایل") || text.includes("تست اپلیکیشن موبایل"));
  const persianUpfrontCost =
    ((text.includes("پرداخت") || text.includes("واریز")) &&
      (text.includes("هزینه") || text.includes("ودیعه") || text.includes("سپرده") || text.includes("بیعانه")) &&
      (text.includes("قبل از شروع") || text.includes("برای شروع") || text.includes("ابتدا") || text.includes("از قبل"))) ||
    ((text.includes("ودیعه") || text.includes("بیعانه") || text.includes("سپرده") || text.includes("اشتراک پولی") || text.includes("هزینه عضویت")) &&
      (text.includes("اجباری") || text.includes("الزامی") || text.includes("ضروری"))) ||
    (text.includes("پرداخت هزینه برای") && (text.includes("آزادسازی") || text.includes("فعال‌سازی") || text.includes("بازکردن")));
  const regulatedLifeSciences = /\b(?:pharmaceutical|pharma|CRO|medical device|clinical trial|pharmacovigilance|regulatory affairs|life sciences)\b/i.test(text);
  const specialistLanguageServices = /\b(?:translation|linguistic validation|localization|localisation)\b/i.test(text);
  const regulatedSpecialistTranslation = regulatedLifeSciences && specialistLanguageServices;
  return installOrAppTask || appOnlyTask || persianInstallTask || persianPaidAppTask ||
    persianUpfrontCost || regulatedSpecialistTranslation ||
    DISALLOWED_TASK_PATTERNS.some((pattern) => pattern.test(text) &&\n      !(browserGameExemption && pattern.source.includes("play|test")));
}


const COUNTRY_NAMES = [
  "United States", "United States of America", "USA", "US", "United Kingdom", "Great Britain", "UK",
  "Canada", "Australia", "New Zealand", "India", "Brazil", "Germany", "France", "Spain", "Italy",
  "Portugal", "Poland", "Ukraine", "Singapore", "Japan", "South Korea", "Netherlands", "Ireland",
  "Sweden", "Norway", "Denmark", "Switzerland", "Austria", "Belgium", "Mexico", "Argentina",
  "South Africa", "Israel", "Turkey", "Türkiye", "United Arab Emirates", "UAE", "Philippines",
  "Indonesia", "Malaysia", "Thailand", "Pakistan", "Bangladesh", "Egypt", "Nigeria", "Kenya"
];

const COUNTRY_PATTERN = COUNTRY_NAMES
  .sort((a, b) => b.length - a.length)
  .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

const COUNTRY_ONLY_PATTERNS = [
  new RegExp(`(?:^|[,;|\\s])(?:${COUNTRY_PATTERN})\\s+(?:based\\s+)?(?:residents?|citizens?|nationals?|candidates?|applicants?)?\\s*only(?:$|[,;|\\s.!])`, "i"),
  new RegExp(`(?:^|[,;|\\s])only\\s+(?:residents?\\s+of\\s+)?(?:${COUNTRY_PATTERN})(?:$|[,;|\\s.!])`, "i"),
  new RegExp(`\\b(?:must|need to|required to)\\s+(?:be\\s+)?(?:based|located|resident|reside)\\s+in\\s+(?:the\\s+)?(?:${COUNTRY_PATTERN})\\b`, "i"),
  new RegExp(`\\b(?:only\\s+)?(?:candidates|applicants|residents)\\s+(?:from|in)\\s+(?:the\\s+)?(?:${COUNTRY_PATTERN})\\b`, "i"),
  new RegExp(`\\b(?:US|UK|Canada|Australia|India|Germany|France|Spain|Italy|Japan)-based\\s+only\\b`, "i")
];

/** True only for explicit country-exclusive eligibility text, not merely a country mention. */
export function isExplicitlyCountryRestricted(value = "") {
  const text = Array.isArray(value) ? value.filter((x) => typeof x === "string").join(", ") : String(value || "");
  if (!text.trim()) return false;
  return COUNTRY_ONLY_PATTERNS.some((pattern) => pattern.test(text));
}

/** Structured allow-lists are restrictions even when the source omits the word "only". */
export function isOutsideAllowedCountries(allowedCountries = [], worldwide = false) {
  if (worldwide === true) return false;
  if (!Array.isArray(allowedCountries) || allowedCountries.length === 0) return false;
  const values = allowedCountries.filter((x) => typeof x === "string").map((x) => x.trim().toLowerCase());
  if (values.some((x) => /worldwide|anywhere|global|all countries|remote - global/.test(x))) return false;
  return values.length > 0;
}
