const EXTERNAL_APPROVAL_ACTIONS = Object.freeze([
  "account_registration",
  "identity_or_kyc_submission",
  "wallet_connection_or_signature",
  "contract_or_terms_acceptance",
  "application_or_bid_submission",
  "public_publication",
  "client_delivery_or_message",
  "purchase_or_fund_transfer"
]);

const INTERNAL_AUTOMATIONS = Object.freeze([
  "source_deduplication",
  "evidence_gap_detection",
  "eligibility_classification",
  "draft_creation",
  "quality_checklist_preparation",
  "delivery_draft_preparation",
  "pending_earnings_record"
]);

/**
 * Separates safe internal preparation from eligibility approval and external actions.
 * Unknown evidence is never treated as eligible. HTTPS links alone do not verify page content.
 */
export function evaluateAutomationPolicy(input = {}) {
  const missingEvidence = Array.isArray(input.missingEvidence)
    ? [...new Set(input.missingEvidence.map(value => String(value).trim()).filter(Boolean))]
    : [];
  const rawCost = input.mandatoryUpfrontCost;
  const costText = typeof rawCost === "string" ? rawCost.trim().toLowerCase() : "";
  const mandatoryUpfrontCost = typeof rawCost === "boolean" ? rawCost
    : /(سپرده|ودیعه|خرید اجباری|هزینه ثبت.?نام|اشتراک اجباری|هزینه آزادسازی برداشت|mandatory deposit|upfront fee|paid subscription|withdrawal unlock fee).*(اجباری|لازم|required|mandatory)|(?:required|mandatory).*(deposit|subscription|upfront fee|withdrawal unlock)/i.test(costText) ? true
    : /(بدون هزینه ثبت.?نام|بدون سپرده|بدون اشتراک اجباری|no mandatory deposit|no upfront fee|no paid subscription)/i.test(costText) ? false
    : null;
  const hardBlocked = input.eligibilityStatus === "ineligible" || mandatoryUpfrontCost === true;
  const evidenceVerified = input.evidenceVerification === "verified" && input.costEvidenceVerified === true;
  const noMandatoryCost = mandatoryUpfrontCost === false;
  const fullyVerified = input.eligibilityStatus === "eligible" && evidenceVerified && noMandatoryCost && missingEvidence.length === 0;
  const decision = hardBlocked ? "blocked"
    : fullyVerified ? "auto_approved_for_internal_processing"
    : "review_required";
  const riskLabels = [];
  if (missingEvidence.includes("country")) riskLabels.push("شرایط کشور محل اقامت نامشخص");
  if (missingEvidence.includes("citizenship")) riskLabels.push("پذیرش تابعیت ایرانی نامشخص");
  if (missingEvidence.includes("kyc")) riskLabels.push("احراز هویت نامشخص");
  if (missingEvidence.includes("phoneVerification")) riskLabels.push("پذیرش شماره تلفن نامشخص");
  if (missingEvidence.some(value => ["payout","provider","withdrawalRoute","asset","network","minimum","fee"].includes(value))) riskLabels.push("مسیر و هزینه برداشت نامشخص");
  if (missingEvidence.includes("entryCost") || mandatoryUpfrontCost === null) riskLabels.push("هزینه اولیه هنوز راستی‌آزمایی نشده");
  if (missingEvidence.includes("content_verification")) riskLabels.push("محتوای منابع رسمی هنوز راستی‌آزمایی نشده");
  if (missingEvidence.includes("source")) riskLabels.push("منبع آگهی نامشخص یا نامعتبر");
  return {
    decision,
    autoApproved: decision === "auto_approved_for_internal_processing",
    internalTasksAllowed: !hardBlocked,
    internalTasks: hardBlocked ? [] : [...INTERNAL_AUTOMATIONS],
    riskLabels: [...new Set(riskLabels)],
    missingEvidence,
    mandatoryUpfrontCost,
    externalActionsAllowed: false,
    humanApprovalRequiredFor: [...EXTERNAL_APPROVAL_ACTIONS],
    explanation: hardBlocked
      ? "محدودیت قطعی یا هزینه اجباری شناسایی شده؛ اجرای این فرصت متوقف است."
      : fullyVerified
        ? "شواهد رسمی و هزینه صفر تأیید شده‌اند؛ فقط آماده‌سازی داخلی خودکار مجاز است."
        : "اطلاعات یا شواهد کافی نیست؛ فرصت حفظ می‌شود اما تأیید صلاحیت و هر اقدام خارجی متوقف می‌ماند."
  };
}
