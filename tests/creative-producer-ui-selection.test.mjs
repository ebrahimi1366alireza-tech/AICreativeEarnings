import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");
const route = await readFile(new URL("../app/api/assistants/run/route.ts", import.meta.url), "utf8");

test("Creative Producer can be selected as a standalone task mode in the studio", () => {
  assert.match(ui, /assistantMode: "full_pipeline"/);
  assert.match(ui, /value="creative_producer">فقط دستیار دوم · Creative Producer/);
  assert.match(ui, /body: JSON\.stringify\(\{ \.\.\.form,/);
});

test("assistant run API preserves and validates only supported assistant modes", () => {
  assert.match(route, /assistantMode: 40/);
  assert.match(route, /\["full_pipeline", "creative_producer", "quality_reviewer"\]\.includes\(String\(input\.assistantMode\)\)/);
  assert.match(route, /حالت اجرای دستیار معتبر نیست/);
});


test("Quality Reviewer can be selected with an explicit draft in the studio", () => {
  assert.match(ui, /value="quality_reviewer">فقط دستیار سوم · Quality Reviewer/);
  assert.match(ui, /value=\{form\.draftForReview\}/);
  assert.match(ui, /پیش‌نویس ارائه‌شده بررسی و اصلاح می‌شود/);
});

test("assistant run API accepts and preserves the standalone Quality Reviewer input", () => {
  assert.match(route, /draftForReview: 8000/);
  assert.match(route, /"quality_reviewer"/);
});
