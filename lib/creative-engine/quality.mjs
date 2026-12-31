const SECRET_PATTERNS = Object.freeze([
  { id: "possible_api_key", pattern: /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{12,})\b/ }
]);
const PLACEHOLDER_PATTERNS = Object.freeze([
  { id: "todo_placeholder", pattern: /\[(?:todo|insert|add|replace)[^\]]*\]/i },
  { id: "lorem_placeholder", pattern: /\blorem ipsum\b/i },
  { id: "unfilled_template", pattern: /\{\{\s*[a-z0-9_. -]+\s*\}\}/i }
]);

export function runCreativeQualityChecks(input = {}) {
  const output = typeof input.output === "string" ? input.output : "";
  const maxLength = Number.isSafeInteger(input.maxLength) && input.maxLength > 0
    ? Math.min(input.maxLength, 500_000)
    : 100_000;
  const checks = [
    { id: "non_empty", passed: Boolean(output.trim()), severity: "error", message: "خروجی خالی نباشد." },
    { id: "reasonable_length", passed: output.length <= maxLength, severity: "error", message: "حجم خروجی از حد مجاز بیشتر نباشد." },
    { id: "no_control_characters", passed: !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(output), severity: "warning", message: "نویسه‌های کنترلی غیرضروری وجود نداشته باشد." },
    { id: "no_excessive_repetition", passed: !/(.)\1{39,}/s.test(output), severity: "warning", message: "تکرار غیرعادی نویسه‌ها بررسی شود." }
  ];
  for (const item of PLACEHOLDER_PATTERNS) {
    checks.push({ id: item.id, passed: !item.pattern.test(output), severity: "warning", message: "جای‌نگهدار یا متن نمونه باقی نمانده باشد." });
  }
  for (const item of SECRET_PATTERNS) {
    checks.push({ id: item.id, passed: !item.pattern.test(output), severity: "error", message: "احتمال وجود کلید یا توکن محرمانه؛ خروجی را منتشر نکنید." });
  }
  checks.push({
    id: "human_review",
    passed: true,
    severity: "review",
    message: "بازبینی انسانی برای صحت، حقوق محتوا و مجوز تجاری الزامی است."
  });
  const blockingFailure = checks.some((item) => !item.passed && item.severity === "error");
  const warnings = checks.filter((item) => !item.passed && item.severity === "warning").map((item) => item.id);
  return {
    ok: !blockingFailure,
    status: blockingFailure ? "rejected" : "review_required",
    checks,
    warnings,
    humanReviewRequired: true,
    externalProcessing: false
  };
}
