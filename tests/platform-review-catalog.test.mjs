import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalog = readFileSync(new URL("../app/components/platform-review-catalog.tsx", import.meta.url), "utf8");
const start = catalog.indexOf('{ name: "Worqen"');
const end = catalog.indexOf('\n  { name: "Anoworks"', start);
const worqen = catalog.slice(start, end);

test("Worqen is review-required and does not turn an Iran location restriction into a passport ban", () => {
  assert.ok(start >= 0 && end > start, "Worqen catalog entry must exist");
  assert.match(worqen, /Persona/);
  assert.match(worqen, /ارمنستان را نام نمی‌برد/);
  assert.match(worqen, /پذیرش پاسپورت ایرانی/);
  assert.match(worqen, /review_required/);
  assert.match(worqen, /کارگر ۰٪ کارمزد پلتفرم/);
  assert.doesNotMatch(worqen, /تابعیت ایرانی در شرایط رسمی ممنوع است|منع صریح اتباع ایران/);
});

const gimiStart = catalog.indexOf('{ name: "GIMI"');
const gimiEnd = catalog.indexOf('\n  { name: "make.fun"', gimiStart);
const gimi = catalog.slice(gimiStart, gimiEnd);

test("GIMI points to the official creator platform and separates file sourcing from personal social posting", () => {
  assert.ok(gimiStart >= 0 && gimiEnd > gimiStart, "GIMI catalog entry must exist");
  assert.match(gimi, /https:\/\/www\.gimi\.co\/creators/);
  assert.match(gimi, /Sourcing campaign/);
  assert.match(gimi, /بدون انتشار در شبکه شخصی/);
  assert.match(gimi, /حداقل برداشت ۱۰ دلار/);
  assert.match(gimi, /پذیرش پاسپورت ایرانی/);
  assert.doesNotMatch(gimi, /https:\/\/gimi\.xyz/);
});
