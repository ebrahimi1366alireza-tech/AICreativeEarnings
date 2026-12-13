import test from "node:test";
import assert from "node:assert/strict";
import { isDuplicateAssistantJob } from "../lib/assistant-job-dedupe.mjs";

test("same active opportunity URL is deduplicated despite feed metadata changes", () => {
  const existing = { status: "review_required", payload: { taskType: "opportunity", sourceUrl: "https://taskmarket.dev/tasks/0xabc", title: "Old title", message: "Old feed copy" } };
  const incoming = { taskType: "opportunity", sourceUrl: "https://taskmarket.dev/tasks/0xabc", title: "Updated title", message: "Updated feed copy" };
  assert.equal(isDuplicateAssistantJob(existing, incoming), true);
});

test("a different opportunity URL is not deduplicated", () => {
  const existing = { status: "review_required", payload: { taskType: "opportunity", sourceUrl: "https://taskmarket.dev/tasks/0xabc" } };
  const incoming = { taskType: "opportunity", sourceUrl: "https://taskmarket.dev/tasks/0xdef" };
  assert.equal(isDuplicateAssistantJob(existing, incoming), false);
});

test("completed or failed jobs do not block a fresh opportunity review", () => {
  const incoming = { taskType: "opportunity", sourceUrl: "https://taskmarket.dev/tasks/0xabc" };
  for (const status of ["received", "failed", "cancelled"]) {
    assert.equal(isDuplicateAssistantJob({ status, payload: { taskType: "opportunity", sourceUrl: incoming.sourceUrl } }, incoming), false);
  }
});

test("non-opportunity jobs retain full stable-payload deduplication", () => {
  const incoming = { taskType: "project_ops", title: "Review app", message: "Inspect app", allowExternalProcessing: false };
  const existing = { status: "queued", payload: { ...incoming, id: "different-id" } };
  assert.equal(isDuplicateAssistantJob(existing, incoming), true);
});

test("a job paused for a human checkpoint remains active for deduplication", () => {
  const incoming = { taskType: "task_execution", title: "Prepare requested text", message: "Translate this brief" };
  const existing = { status: "paused_for_human", payload: { ...incoming, id: "same-job" } };
  assert.equal(isDuplicateAssistantJob(existing, incoming), true);
});
