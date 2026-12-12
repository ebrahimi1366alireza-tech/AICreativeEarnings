import { getTaskCapability } from "./task-capability-registry.mjs";

const REQUIRED_INPUTS = {
  image: ["brief"], video: ["brief"], audio: ["brief"], text: ["brief"],
  translation: ["sourceText", "targetLanguage"],
  transcription: ["sourceAsset"], research: ["question"],
  survey: ["surveySpecification"], data_labeling: ["datasetReference", "labelingRules"],
  document: ["sourceAssetOrBrief"], design: ["brief"],
  software_qa: ["target", "testCases"], browser_task: ["taskInstructions"],
  coding: ["requirements"]
};

const HUMAN_ONLY_ACTIONS = new Set([
  "identity_verification", "selfie", "passport_upload", "wallet_connection",
  "payment", "purchase", "contract_acceptance", "external_submission"
]);

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Routes a general task without passing it through opportunity eligibility.
 * This is a safe orchestration boundary, not a provider or browser executor.
 */
export function routeTaskExecution(input = {}) {
  const capability = getTaskCapability(input.contentType || input.taskCategory || input.taskKind);
  if (!capability.found) {
    return { ok: false, status: "unsupported_task_type", error: "نوع تسک در فهرست قابلیت‌ها تعریف نشده است.", capability };
  }

  const required = REQUIRED_INPUTS[capability.id] || ["brief"];
  const inputValues = {
    brief: input.brief || input.message,
    sourceText: input.sourceText || input.message,
    targetLanguage: input.targetLanguage || input.specifications,
    sourceAsset: input.sourceAsset || input.existingAssets,
    question: input.question || input.message,
    surveySpecification: input.surveySpecification || input.message,
    datasetReference: input.datasetReference || input.sourceText || input.existingAssets,
    labelingRules: input.labelingRules || input.message,
    sourceAssetOrBrief: input.sourceAssetOrBrief || input.sourceAsset || input.message,
    target: input.target || input.platform || input.sourceUrl,
    testCases: input.testCases || input.message,
    taskInstructions: input.taskInstructions || input.message,
    requirements: input.requirements || input.message
  };
  const missingInputs = required.filter((key) => !nonEmpty(inputValues[key]));
  const budget = String(input.budget ?? "0").trim();
  const zeroBudget = /^(0|0\.0+|free|رایگان|صفر)$/i.test(budget);
  const budgetApprovalRequired = !zeroBudget && input.budgetApproved !== true;
  const rights = String(input.rights || "unknown");
  const rightsBlocked = ["prohibited", "not_owned", "unlicensed"].includes(rights);
  const rightsReviewRequired = ["image", "video", "audio", "text", "design", "transcription", "document"].includes(capability.id) && (rights === "unknown" || rights === "unverified");
  const externalActions = Array.isArray(input.externalActions) ? input.externalActions : [];
  const humanApprovalActions = externalActions.filter((action) => HUMAN_ONLY_ACTIONS.has(String(action)));

  let status = "waiting_for_executor";
  if (missingInputs.length) status = "needs_input";
  else if (rightsBlocked) status = "blocked_rights";
  else if (rightsReviewRequired) status = "awaiting_rights_review";
  else if (budgetApprovalRequired) status = "awaiting_budget_approval";

  const stages = [
    { id: "opportunity_triage", assistant: "Task Intake Assistant", status: missingInputs.length ? "needs_input" : "intake_validated", output: { capability: capability.id, missingInputs } },
    { id: "creative_production", assistant: "Creative Producer", status: status === "waiting_for_executor" ? "blocked_provider_unavailable" : status, output: { executionPerformed: false, providerRequired: true, capability: capability.id } },
    { id: "quality_review", assistant: "Quality Reviewer", status: "not_started_no_deliverable", output: { mediaInspectionPerformed: false } },
    { id: "delivery_preparation", assistant: "Delivery Assistant", status: "not_started_no_deliverable", output: { uploadPerformed: false, sendPerformed: false } },
    { id: "earnings_audit", assistant: "Earnings Auditor", status: "not_started_no_deliverable", output: { paymentVerificationPerformed: false } }
  ];

  return {
    ok: true,
    taskType: "task_execution",
    project: {
      id: String(input.id || ""),
      title: String(input.title || "").trim(),
      currentStage: stages.find((stage) => !["intake_validated"].includes(stage.status))?.id || "task_execution",
      status,
      externalActionsPerformed: false
    },
    capability: {
      id: capability.id,
      label: capability.label,
      inputs: capability.inputs,
      outputs: capability.outputs,
      providerStatus: "not_connected",
      canExecute: false
    },
    requiredInputs: required,
    missingInputs,
    budget: { amount: budget, zeroBudget, approvalRequired: budgetApprovalRequired },
    rights: { status: rights, blocked: rightsBlocked, reviewRequired: rightsReviewRequired },
    humanApproval: {
      required: humanApprovalActions.length > 0,
      actions: humanApprovalActions
    },
    stages,
    execution: {
      performed: false,
      status: missingInputs.length ? "needs_input" : rightsBlocked ? "blocked_rights" : rightsReviewRequired ? "awaiting_rights_review" : budgetApprovalRequired ? "awaiting_budget_approval" : "waiting_for_executor",
      providerInvocationCount: 0
    },
    eventLog: stages.map((stage) => ({ event: "task_stage_routed", stage: stage.id, status: stage.status })),
    limitations: [
      "این مسیر از ارزیابی فرصت درآمدی جداست و نوع تسک را به قابلیت متناظر هدایت می‌کند.",
      "ابزار تولید یا اجرای واقعی هنوز به این مسیر متصل نیست؛ هیچ خروجی ساختگی به‌عنوان فایل نهایی ثبت نمی‌شود.",
      "کنترل کیفیت فایل، آپلود، ارسال و اثبات پرداخت فقط پس از اتصال ابزارهای واقعی قابل اجراست.",
      "اقدام‌های هویتی، مالی و ارسال نهایی خارج از اجرای خودکار باقی می‌مانند."
    ]
  };
}
