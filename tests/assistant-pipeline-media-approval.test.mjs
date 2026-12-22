import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");

test("image generation and API budget approvals are independent controls", () => {
  assert.match(component, /const \[mediaGenerationApproved, setMediaGenerationApproved\] = useState\(false\)/);
  assert.match(component, /const \[mediaBudgetApproved, setMediaBudgetApproved\] = useState\(false\)/);
  assert.match(component, /mediaGenerationApproved, browserAutomationApproved, meteredBrowserUsageApproved, browserProfileUseApproved, budgetApproved: form\.contentType === "browser_task" \? browserBudgetApproved : mediaBudgetApproved/);
  assert.match(component, /checked=\{mediaGenerationApproved\}/);
  assert.match(component, /checked=\{mediaBudgetApproved\}/);
  assert.doesNotMatch(component, /budgetApproved: mediaGenerationApproved/);
});

test("changing the task and submitting it resets both one-request approvals", () => {
  assert.match(component, /setMediaGenerationApproved\(false\); setMediaBudgetApproved\(false\)/);
  assert.match(component, /setMediaGenerationApproved\(false\);\s*setMediaBudgetApproved\(false\);\s*setBrowserAutomationApproved\(false\);\s*setMeteredBrowserUsageApproved\(false\);\s*setBrowserBudgetApproved\(false\);\s*setBrowserProfileUseApproved\(false\);/);
});

test("video and audio task execution is enabled for text-only preproduction drafts", () => {
  assert.doesNotMatch(component, /form\.taskType === "task_execution" && \["video", "audio"\]\.includes\(form\.contentType\)\)\s*\{\s*setNotice/);
  assert.match(component, /طرح تولید ویدئو \(متنی\)/);
  assert.match(component, /طرح تولید صدا و موسیقی \(متنی\)/);
  assert.match(component, /فایل ویدئو یا صوت واقعی ساخته نمی‌شود/);
  assert.doesNotMatch(component, /در انتظار انتشار worker/);
});


test("browser reports clearly remain blocked from delivery and earnings until content review", () => {
  assert.match(component, /این گزارش فقط از نظر یکپارچگی فایل و ذخیره‌سازی بررسی شده است/);
  assert.match(component, /صحت محتوای آن هنوز تأیید نشده/);
  assert.match(component, /بازبینی انسانی محتوا لازم است/);
  assert.match(component, /تأیید تحویل، تحویل دستی و ثبت درآمد برای این گزارش مجاز نیست/);
});


test("generated private images receive a signed preview and explicit human-review controls", () => {
  assert.match(component, /function PrivateMediaReview/);
  assert.match(component, /\/api\/production-orders\/.*\/assets/);
  assert.match(component, /\["image\/png", "image\/jpeg", "image\/webp"\]/);
  assert.match(component, /بازبینی انسانی تصویر تولیدشده/);
  assert.match(component, /تأیید فقط مجوز تحویل دستی همین فایل خصوصی است/);
  assert.match(component, /\["image", "design"\]\.includes\(media\?\.kind\)/);
  assert.match(component, /<ManualDeliveryLedger runId=\{item\.id\} \/>/);
});


test("private design assets use the same owner-scoped preview, human review and manual ledger path", () => {
  assert.match(component, /\["image", "design"\]\.includes\(media\?\.kind\)/);
  assert.match(component, /kind === "design" \? "پیش‌نمایش طراحی خصوصی"/);
  assert.match(component, /\["image", "design"\]\.includes\(item\.result\?\.execution\?\.generatedMedia\?\.kind\)/);
});


test("graphic design is enabled only with separate one-request media and budget approvals", () => {
  assert.match(component, /<option value="design">طراحی گرافیک \(خروجی تصویر خصوصی\)<\/option>/);
  assert.match(component, /\["image", "design"\]\.includes\(form\.contentType\)/);
  assert.match(component, /اجازه تولید واقعی تصویر یا طرح گرافیکی با مدل Gemini/);
  assert.match(component, /بودجه یا هزینه احتمالی API برای تولید همین تصویر یا طرح را جداگانه تأیید می‌کنم/);
});
