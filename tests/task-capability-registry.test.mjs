import test from "node:test";
import assert from "node:assert/strict";
import { getTaskCapability, listTaskCapabilities } from "../lib/task-capability-registry.mjs";

test("catalog covers creative, knowledge, operational and technical task families", () => {
  const ids = listTaskCapabilities().map((item) => item.id);
  for (const id of ["image", "video", "audio", "text", "translation", "transcription", "research", "survey", "data_labeling", "document", "design", "software_qa", "browser_task", "coding"]) {
    assert.ok(ids.includes(id), `missing capability: ${id}`);
  }
});

test("Persian and English aliases resolve to canonical task types", () => {
  assert.equal(getTaskCapability("عکس").id, "image");
  assert.equal(getTaskCapability("موسیقی").id, "audio");
  assert.equal(getTaskCapability("نظرسنجی").id, "survey");
  assert.equal(getTaskCapability("browser").id, "browser_task");
  assert.equal(getTaskCapability("ترجمه").id, "translation");
});

test("unknown task types are not silently routed to another executor", () => {
  const result = getTaskCapability("mystery-task");
  assert.equal(result.found, false);
  assert.equal(result.canExecute, false);
  assert.equal(result.executionStatus, "unsupported_task_type");
});

test("catalog never claims execution before a provider is connected", () => {
  for (const item of listTaskCapabilities()) {
    assert.equal(item.canExecute, false);
    assert.equal(item.executionStatus, "provider_not_connected");
    assert.equal(item.humanApprovalRequired, true);
  }
});
