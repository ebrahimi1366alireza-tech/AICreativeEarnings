import test from "node:test";
import assert from "node:assert/strict";
import { selectEffectiveCheckRun } from "../lib/required-check-selection.mjs";

const run = (id, status, conclusion, created_at) => ({ id, status, conclusion, created_at });

test("ignores a newer cancelled duplicate when an earlier run succeeded", () => {
  const selected = selectEffectiveCheckRun([
    run(2, "completed", "cancelled", "2026-12-10T10:02:00Z"),
    run(1, "completed", "success", "2026-12-10T10:01:00Z")
  ]);
  assert.equal(selected.id, 1);
  assert.equal(selected.conclusion, "success");
});

test("does not hide a newer genuine failure behind an older success", () => {
  const selected = selectEffectiveCheckRun([
    run(2, "completed", "failure", "2026-12-10T10:02:00Z"),
    run(1, "completed", "success", "2026-12-10T10:01:00Z")
  ]);
  assert.equal(selected.id, 2);
  assert.equal(selected.conclusion, "failure");
});

test("waits for a newer active rerun instead of passing on stale success", () => {
  const selected = selectEffectiveCheckRun([
    run(2, "in_progress", null, "2026-12-10T10:02:00Z"),
    run(1, "completed", "success", "2026-12-10T10:01:00Z")
  ]);
  assert.equal(selected.id, 2);
  assert.equal(selected.status, "in_progress");
});

test("does not pass when every matching check was cancelled or skipped", () => {
  const selected = selectEffectiveCheckRun([
    run(2, "completed", "cancelled", "2026-12-10T10:02:00Z"),
    run(1, "completed", "skipped", "2026-12-10T10:01:00Z")
  ]);
  assert.equal(selected.id, 2);
  assert.equal(selected.conclusion, "cancelled");
});
