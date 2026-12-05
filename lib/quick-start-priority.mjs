const textOf = (item = {}) => [item.title, item.description, item.stream, item.actionNote, item.budgetScope, ...(Array.isArray(item.types) ? item.types : [])].filter(Boolean).join(" ").toLowerCase();

const EASY_PATTERNS = [
  /\b3[- ]question\b|\bthree[- ]question\b|\b3[- ]sentence\b|\bthree[- ]sentence\b/,
  /\b60\s*[-–]\s*80\s*words?\b/,
  /\bshort (survey|translation|proofread|text|description)\b/,
  /\b(simple|quick) (survey|translation|labeling|data entry)\b/,
  /\b(translate|translation).{0,80}\b(3|three) sentences?\b/
];

const SETUP_REQUIRED_PATTERNS = [
  /tap verified|visa cardholder|agent[- ]only|worker fit:\\s*agent|hosted agent|cli\\/api taskmarket/i
];

const COMPLEX_PATTERNS = [
  /soundscape|sound design|full[- ]stack|software development|mobile app|web application/,
  /long[- ]form|research report|multi[- ]page|3d model|3d animation|game audio/,
  /full video production|documentary|complex animation|custom platform|full original song|3 to 5 minutes|mp3 or wav|original melody/
];

export function classifyQuickStartEffort(item = {}) {
  const text = textOf(item);
  const limitedSlots = /\bfirst\s+\d+\s+(valid|entries|winners|paid)|\bup to\s+\d+\b/i.test(text);
  if (SETUP_REQUIRED_PATTERNS.some(pattern => pattern.test(text))) {
    return { level: "setup_required", rank: 0, label: "نیازمند راه‌اندازی عامل و تأیید Visa", limitedSlots };
  }
  if (COMPLEX_PATTERNS.some(pattern => pattern.test(text))) {
    return { level: "complex", rank: 0, label: "زمان‌بر", limitedSlots };
  }
  if (EASY_PATTERNS.some(pattern => pattern.test(text))) {
    return { level: "easy", rank: 3, label: "سریع و ساده", limitedSlots };
  }
  if (/survey|translation|translate|proofread|riddle|microtask|labeling|data entry|short/i.test(text)) {
    return { level: "moderate", rank: 2, label: "نسبتاً ساده", limitedSlots };
  }
  return { level: "unknown", rank: 1, label: "زمان انجام نامشخص", limitedSlots };
}

export function compareQuickStartEffort(a, b) {
  const left = classifyQuickStartEffort(a);
  const right = classifyQuickStartEffort(b);
  return right.rank - left.rank || Number(left.limitedSlots) - Number(right.limitedSlots) || (Number(b.score) || 0) - (Number(a.score) || 0);
}
