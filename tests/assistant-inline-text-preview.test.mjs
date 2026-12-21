import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");

test("review-required text drafts can be read inline before owner approval", () => {
  assert.match(source, /item\.status === "review_required"[\s\S]*?draft\?\.kind === "text_draft"/);
  assert.match(source, /مشاهده متن کامل پیش‌نویس برای بازبینی/);
  assert.match(source, /aria-label="متن کامل پیش‌نویس"/);
  assert.match(source, /\{draft\.content\}/);
});

test("inline text preview is read-only and does not approve or deliver a draft", () => {
  const previewStart = source.indexOf("مشاهده متن کامل پیش‌نویس برای بازبینی");
  const previewEnd = source.indexOf("دانلود خروجی ذخیره‌شده (Markdown)", previewStart);
  assert.ok(previewStart >= 0 && previewEnd > previewStart);
  const preview = source.slice(previewStart, previewEnd);
  assert.ok(!preview.includes("reviewDeliverable"));
  assert.ok(!preview.includes("fetch("));
  assert.ok(!preview.includes("approved_for_manual_delivery"));
});
