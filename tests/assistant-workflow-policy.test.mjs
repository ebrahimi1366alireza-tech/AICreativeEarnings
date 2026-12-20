import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluateAssistantWorkflowType } from "../lib/assistant-workflow-policy.mjs";

test("general task execution and internal project operations remain available while opportunity workflows are paused", () => {
  assert.equal(evaluateAssistantWorkflowType("task_execution").ok, true);
  assert.equal(evaluateAssistantWorkflowType("project_ops").ok, true);
  assert.equal(evaluateAssistantWorkflowType("creative_task").ok, true);
  assert.equal(evaluateAssistantWorkflowType("general_task").ok, true);
});

test("opportunity, client-opportunity and platform-review submissions fail closed while paused", () => {
  for (const taskType of ["opportunity", "client_opportunity", "platform_review"]) {
    const result = evaluateAssistantWorkflowType(taskType);
    assert.equal(result.ok, false);
    assert.equal(result.status, 423);
    assert.equal(result.reason, "opportunity_workflow_paused");
  }
});

test("opportunity workflows require an explicit server-side enable flag to resume", () => {
  for (const taskType of ["opportunity", "client_opportunity", "platform_review"]) {
    assert.equal(evaluateAssistantWorkflowType(taskType, { opportunityWorkflowEnabled: true }).ok, true);
  }
});

test("missing and unknown workflow types are rejected instead of falling through to opportunity triage", () => {
  for (const taskType of [undefined, null, "", "unknown", "browser_task"]) {
    const result = evaluateAssistantWorkflowType(taskType);
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
    assert.equal(result.reason, "unsupported_workflow_type");
  }
});

test("assistant API enforces the workflow policy before writing to the queue", () => {
  const route = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(route, /evaluateAssistantWorkflowType\(input\.taskType/);
  assert.match(route, /process\.env\.OPPORTUNITY_WORKFLOW_ENABLED === "true"/);
  assert.match(route, /workflowDecision\.status/);
});

test("assistant UI defaults to general task execution and disables the opportunity workflow", () => {
  const ui = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(ui, /taskType: "task_execution"/);
  assert.match(ui, /contentType: "text"/);
  assert.match(ui, /<option value="opportunity" disabled>/);
  assert.match(ui, /restored\.taskType = "task_execution"/);
  assert.match(ui, /restored\.contentType = "text"/);
  assert.match(ui, /طراحی پرسشنامه \(نه تکمیل نظرسنجی‌های ثالث\)/);
  assert.match(ui, /ساخت سند متنی Markdown/);
  assert.match(ui, /پیش‌نویس کد \(بدون اعمال خودکار به مخزن\)/);
});

test("opportunity discovery API stays closed unless its explicit server-side flag is enabled", () => {
  const route = readFileSync("app/api/opportunities/discover/route.ts", "utf8");
  assert.match(route, /process\.env\.OPPORTUNITY_DISCOVERY_ENABLED === "true"/);
  assert.match(route, /if \(!OPPORTUNITY_DISCOVERY_ENABLED\)/);
  assert.match(route, /status: 423/);
  assert.match(route, /jobs: \[\]/);
});

test("scheduled opportunity discovery remains hard-disabled inside the background worker", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(worker, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
});
