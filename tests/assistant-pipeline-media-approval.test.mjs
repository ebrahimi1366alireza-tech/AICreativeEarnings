import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");

test("image generation and API budget approvals are independent controls", () => {
  assert.match(component, /const \[mediaGenerationApproved, setMediaGenerationApproved\] = useState\(false\)/);
  assert.match(component, /const \[mediaBudgetApproved, setMediaBudgetApproved\] = useState\(false\)/);
  assert.match(component, /mediaGenerationApproved, budgetApproved: mediaBudgetApproved/);
  assert.match(component, /checked=\{mediaGenerationApproved\}/);
  assert.match(component, /checked=\{mediaBudgetApproved\}/);
  assert.doesNotMatch(component, /budgetApproved: mediaGenerationApproved/);
});

test("changing the task and submitting it resets both one-request approvals", () => {
  assert.match(component, /setMediaGenerationApproved\(false\); setMediaBudgetApproved\(false\)/);
  assert.match(component, /setMediaGenerationApproved\(false\);\s*setMediaBudgetApproved\(false\);\s*\}\s*\}/);
});

test("video and audio task execution is blocked until the matching worker version is released", () => {
  assert.match(component, /form\.taskType === "task_execution" && \["video", "audio"\]\.includes\(form\.contentType\)/);
  assert.match(component, /در انتظار انتشار worker/);
  assert.match(component, /هیچ کاری به صف ارسال نشد/);
});
