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

test("manual triage test mode enables only the opportunity triage workflow", () => {
  assert.equal(evaluateAssistantWorkflowType("opportunity", { opportunityTriageTestMode: true }).ok, true);
  for (const taskType of ["client_opportunity", "platform_review"]) {
    assert.equal(evaluateAssistantWorkflowType(taskType, { opportunityTriageTestMode: true }).ok, false);
  }
});

test("the broader opportunity enable flag remains separate and explicit", () => {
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

test("assistant API enforces the owner-only test flag before writing to the queue", () => {
  const route = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(route, /evaluateAssistantWorkflowType\(input\.taskType/);
  assert.match(route, /ASSISTANT_OPPORTUNITY_TRIAGE_TEST_MODE === "true"/);
  assert.match(route, /rawInput\.opportunityTriageTestMode === true/);
  assert.match(route, /allowFreeWebResearch/);
  assert.doesNotMatch(route, /opportunityTriageTestMode: true, allowExternalProcessing: true/);
  assert.match(route, /workflowDecision\.status/);
});

test("assistant UI defaults to general task execution and exposes manual triage only when server-enabled", () => {
  const ui = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(ui, /taskType: "task_execution"/);
  assert.match(ui, /contentType: "text"/);
  assert.match(ui, /<option value="opportunity" disabled=\{!opportunityTriageTestEnabled\}>/);
  assert.match(ui, /opportunityTriageTestMode: form\.taskType === "opportunity" && opportunityTriageTestEnabled/);
  assert.match(ui, /if\(e\.target\.value==="opportunity"\)\{setAiConsent\(false\);setFreeWebResearchConsent\(false\);\}/);
  assert.match(ui, /allowFreeWebResearch: form\.taskType === "opportunity" && opportunityTriageTestEnabled && freeWebResearchConsent/);
  assert.match(ui, /دریافت HTTPS امنِ بومی پروژه/);
  assert.match(ui, /مرورگر ابری و TinyFish Browser\\/Agent برای این پروژه غیرفعال‌اند/);
  assert.doesNotMatch(ui, /مصرف اعتبار اندازه‌گیری‌شده TinyFish|سقف دلاری سخت/);
  assert.match(ui, /form\.taskType === "opportunity" && opportunityTriageTestEnabled\s*\? <>/);
  assert.match(ui, /form\.taskType !== "task_execution" && !\(form\.taskType === "opportunity" && opportunityTriageTestEnabled\)/);
  assert.match(ui, /restored\.taskType = "task_execution"/);
  assert.match(ui, /restored\.contentType = "text"/);
});

test("opportunity discovery API stays hard-disabled", () => {
  const route = readFileSync("app/api/opportunities/discover/route.ts", "utf8");
  assert.match(route, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
  assert.match(route, /if \(!OPPORTUNITY_DISCOVERY_ENABLED\)/);
  assert.match(route, /status: 423/);
  assert.match(route, /jobs: \[\]/);
});

test("scheduled opportunity discovery stays hard-disabled while manual test mode is separate", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(worker, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
  assert.match(worker, /const opportunityTriageJob/);
  assert.match(worker, /opportunity_scan/);
  assert.match(worker, /modelClient,/);
});

test("test mode is exposed only to the configured owner and remains server-flag gated", () => {
  const status = readFileSync("app/api/assistants/status/route.ts", "utf8");
  assert.match(status, /JOB_INTELLIGENCE_OWNER_EMAIL/);
  assert.match(status, /isOwner && process\.env\.ASSISTANT_OPPORTUNITY_TRIAGE_TEST_MODE === "true"/);
});
