import test from "node:test";
import assert from "node:assert/strict";
import { combineTaskSourceText } from "../supabase/functions/assistant-jobs-worker/task-source-text.mjs";

test("joins existing task text and extracted attachments with real blank lines", () => {
  assert.equal(combineTaskSourceText("Task brief", "Attachment contents"), "Task brief\n\nAttachment contents");
});

test("ignores empty attachment text without adding separators", () => {
  assert.equal(combineTaskSourceText("Task brief", "  "), "Task brief");
  assert.equal(combineTaskSourceText("", "Attachment contents"), "Attachment contents");
  assert.equal(combineTaskSourceText(null, null), "");
});
