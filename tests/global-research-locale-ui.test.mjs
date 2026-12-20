import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
const router = readFileSync("supabase/functions/assistant-jobs-worker/task-execution-router.mjs", "utf8");

test("research UI collects a two-letter language or country and refuses implicit defaults", () => {
  assert.match(ui, /researchLanguage/);
  assert.match(ui, /researchLocation/);
  assert.match(ui, /form\.contentType === "research"/);
  assert.match(ui, /حداقل یکی از زبان یا کشور را مشخص کن/);
  assert.match(ui, /جست‌وجوی پیش‌فرض آمریکا\/انگلیسی اجرا نمی‌شود/);
  assert.match(ui, /زبان را سرویس جست‌وجو تعیین می‌کند/);
  assert.match(ui, /US,GB,DE,IN,CA/);
});

test("assistant API preserves locale fields and router uses them instead of hardcoded region or language", () => {
  assert.match(api, /researchLocation: 20, researchLanguage: 2/);
  assert.match(router, /searchAndFetch\(inputValues\.question, researchLocale\)/);
  assert.doesNotMatch(router, /location:\s*"AM",\s*language:\s*"en"/);
});
