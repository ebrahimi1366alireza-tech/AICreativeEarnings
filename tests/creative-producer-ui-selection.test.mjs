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
  assert.match(route, /\["full_pipeline", "creative_producer", "quality_reviewer", "delivery_preparation", "earnings_audit"\]\.includes\(String\(input\.assistantMode\)\)/);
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


test("Delivery Assistant can be selected with a deliverable draft in the studio", () => {
  assert.match(ui, /value="delivery_preparation">فقط دستیار چهارم · Delivery Assistant/);
  assert.match(ui, /value=\{form\.draftForDelivery\}/);
  assert.match(ui, /value=\{form\.qualityReview\}/);
  assert.match(ui, /هیچ فایل یا پیامی ارسال نمی‌شود/);
});

test("assistant run API accepts standalone Delivery Assistant inputs", () => {
  assert.match(route, /draftForDelivery: 8000/);
  assert.match(route, /qualityReview: 8000/);
  assert.match(route, /"delivery_preparation"/);
});


test("Earnings Auditor can be selected with evidence summaries in the studio", () => {
  assert.match(ui, /value="earnings_audit">فقط دستیار پنجم · Earnings Auditor/);
  assert.match(ui, /value=\{form\.draftForAudit\}/);
  assert.match(ui, /value=\{form\.customerAcceptanceEvidence\}/);
  assert.match(ui, /value=\{form\.paymentEvidence\}/);
  assert.match(ui, /پرداخت تأیید یا درآمد ثبت نمی‌شود/);
});

test("assistant run API accepts standalone Earnings Auditor evidence summaries", () => {
  assert.match(route, /draftForAudit: 8000/);
  assert.match(route, /paymentEvidence: 8000/);
  assert.match(route, /customerAcceptanceEvidence: 8000/);
  assert.match(route, /"earnings_audit"/);
});
