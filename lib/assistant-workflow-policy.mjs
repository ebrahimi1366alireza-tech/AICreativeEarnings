const SUPPORTED_WORKFLOW_TYPES = new Set([
  "task_execution", "creative_task", "general_task", "project_ops",
  "opportunity", "client_opportunity", "platform_review"
]);
const PAUSED_OPPORTUNITY_WORKFLOW_TYPES = new Set(["opportunity", "client_opportunity", "platform_review"]);

export function evaluateAssistantWorkflowType(value, { opportunityWorkflowEnabled = false, opportunityTriageTestMode = false } = {}) {
  const taskType = typeof value === "string" ? value.trim() : "";
  if (!taskType || !SUPPORTED_WORKFLOW_TYPES.has(taskType)) {
    return { ok: false, status: 400, reason: "unsupported_workflow_type", taskType };
  }
  const testModeAllowsOnlyManualTriage = opportunityTriageTestMode === true && taskType === "opportunity";
  if (!opportunityWorkflowEnabled && !testModeAllowsOnlyManualTriage && PAUSED_OPPORTUNITY_WORKFLOW_TYPES.has(taskType)) {
    return { ok: false, status: 423, reason: "opportunity_workflow_paused", taskType };
  }
  return { ok: true, status: 200, reason: null, taskType };
}
