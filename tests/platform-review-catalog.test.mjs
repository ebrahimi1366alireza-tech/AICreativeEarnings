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
