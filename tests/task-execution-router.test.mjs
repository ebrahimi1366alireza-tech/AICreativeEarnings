import test from "node:test";
import assert from "node:assert/strict";
import { routeTaskExecution } from "../supabase/functions/assistant-jobs-worker/task-execution-router.mjs";

test("general task routes to its own capability instead of opportunity triage", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Translate product page", contentType: "translation", sourceText: "Hello", targetLanguage: "Persian", rights: "owned" });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "task_execution");
  assert.equal(result.capability.id, "translation");
  assert.equal(result.stages[0].id, "opportunity_triage");
  assert.equal(result.stages[0].assistant, "Task Intake Assistant");
  assert.equal(result.project.status, "waiting_for_executor");
  assert.equal(result.execution.performed, false);
});

test("missing task inputs are reported without starting execution", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Translate page", contentType: "translation" });
  assert.equal(result.project.status, "needs_input");
  assert.deepEqual(result.missingInputs, ["sourceText", "targetLanguage"]);
  assert.equal(result.execution.providerInvocationCount, 0);
});

test("nonzero spend is held until explicit budget approval", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Video", contentType: "video", brief: "A short clip", rights: "owned", budget: "3 USD" });
  assert.equal(result.project.status, "awaiting_budget_approval");
  assert.equal(result.budget.approvalRequired, true);
});

test("prohibited rights block a task before execution", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Image", contentType: "image", brief: "A poster", rights: "prohibited" });
  assert.equal(result.project.status, "blocked_rights");
  assert.equal(result.execution.performed, false);
});

test("unknown task kinds fail closed", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Unknown", contentType: "magic" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "unsupported_task_type");
});

test("external identity and financial actions are explicitly held for the human", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Create account", contentType: "browser_task", taskInstructions: "Fill public profile", externalActions: ["identity_verification", "payment"] });
  assert.equal(result.humanApproval.required, true);
  assert.deepEqual(result.humanApproval.actions, ["identity_verification", "payment"]);
  assert.equal(result.execution.performed, false);
});

test("unknown rights require review before any provider can run", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Image", contentType: "image", brief: "A poster" });
  assert.equal(result.project.status, "awaiting_rights_review");
  assert.equal(result.rights.reviewRequired, true);
  assert.equal(result.execution.performed, false);
});

test("client-supplied creative assets require rights evidence review", () => {
  const result = routeTaskExecution({ taskType: "task_execution", title: "Edit client video", contentType: "video", brief: "Edit supplied footage", rights: "client_supplied" });
  assert.equal(result.project.status, "awaiting_rights_review");
  assert.equal(result.rights.reviewRequired, true);
  assert.equal(result.execution.performed, false);
});
