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
  const missingInputs = required.filter((key) => !nonEmpty(input[key]));
  const budget = String(input.budget ?? "0").trim();
  const zeroBudget = /^(0|0\.0+|free|رایگان|صفر)$/i.test(budget);
  const budgetApprovalRequired = !zeroBudget && input.budgetApproved !== true;
  const rights = String(input.rights || "unknown");
  const rightsBlocked = ["prohibited", "not_owned", "unlicensed"].includes(rights);
  const externalActions = Array.isArray(input.externalActions) ? input.externalActions : [];
  const humanApprovalActions = externalActions.filter((action) => HUMAN_ONLY_ACTIONS.has(String(action)));

  let status = "waiting_for_executor";
  if (missingInputs.length) status = "needs_input";
  else if (rightsBlocked) status = "blocked_rights";
  else if (rights === "unknown" || rights === "unverified") status = "awaiting_rights_review";
  else if (budgetApprovalRequired) status = "awaiting_budget_approval";

  const stages = [
    { id: "task_intake", assistant: "Task Intake Assistant", status: missingInputs.length ? "needs_input" : "intake_validated", output: { capability: capability.id, missingInputs } },
    { id: "task_execution", assistant: "Creative Producer", status: status === "waiting_for_executor" ? "blocked_provider_unavailable" : status, output: { executionPerformed: false, providerRequired: true, capability: capability.id } },
    { id: "task_quality", assistant: "Quality Reviewer", status: "not_started_no_deliverable", output: { mediaInspectionPerformed: false } },
    { id: "task_delivery", assistant: "Delivery Assistant", status: "not_started_no_deliverable", output: { uploadPerformed: false, sendPerformed: false } },
    { id: "task_earnings", assistant: "Earnings Auditor", status: "not_started_no_deliverable", output: { paymentVerificationPerformed: false } }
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
    rights: { status: rights, blocked: rightsBlocked, reviewRequired: rights === "unknown" || rights === "unverified" },
    humanApproval: {
      required: humanApprovalActions.length > 0,
      actions: humanApprovalActions
    },
    stages,
    execution: {
      performed: false,
      status: missingInputs.length ? "needs_input" : rightsBlocked ? "blocked_rights" : rights === "unknown" || rights === "unverified" ? "awaiting_rights_review" : budgetApprovalRequired ? "awaiting_budget_approval" : "waiting_for_executor",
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
