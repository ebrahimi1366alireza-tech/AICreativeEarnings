import test from "node:test";
import assert from "node:assert/strict";
import { isTerminalCreativeJobStatus } from "../lib/creative-job-status.mjs";

test("completed, failed, and human-paused creative jobs stop polling", () => {
  for (const status of ["review_required", "failed", "paused_for_human"]) {
    assert.equal(isTerminalCreativeJobStatus(status), true, status);
  }
});

test("queued and active creative jobs remain pollable", () => {
  for (const status of ["queued", "running", "processing", "awaiting_review"]) {
    assert.equal(isTerminalCreativeJobStatus(status), false, status);
  }
});

test("unknown and non-string statuses fail closed as non-terminal", () => {
  for (const status of [undefined, null, 1, {}, "completed", "cancelled", ""]) {
    assert.equal(isTerminalCreativeJobStatus(status), false);
  }
});
