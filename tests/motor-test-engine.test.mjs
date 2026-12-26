import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const runner = readFileSync(new URL("../scripts/motor-test-engine.mjs", import.meta.url), "utf8");
const workflow = readFileSync(new URL("../.github/workflows/motor-test-engine.yml", import.meta.url), "utf8");
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const androidFlow = readFileSync(new URL("../maestro/flows/app-launch.yaml", import.meta.url), "utf8");

test("Motor Test Engine runs mapping, type, unit, production and browser suites", () => {
  for (const expected of [
    'args: ["run", "test:map"]',
    'args: ["run", "lint"]',
    'args: ["test"]',
    'args: ["run", "build"]',
    'args: ["run", "test:e2e"]',
  ]) assert.ok(runner.includes(expected), "missing suite: " + expected);
});

test("Motor Test Engine exposes local and CI commands", () => {
  assert.equal(packageJson.scripts["motor:test"], "node scripts/motor-test-engine.mjs");
  assert.equal(packageJson.scripts["motor:test:ci"], "node scripts/motor-test-engine.mjs --ci");
});

test("Motor Test Engine CI retains reports and does not require an Android emulator", () => {
  assert.ok(workflow.includes("npm run motor:test:ci"));
  assert.ok(workflow.includes("actions/upload-artifact@v4"));
  assert.ok(workflow.includes("workflow_dispatch:"));
  assert.ok(!workflow.includes("maestro test"));
  assert.ok(!workflow.includes("adb "));
});

test("Android Maestro smoke covers native launch, message center and notification delivery", () => {
  for (const expected of [
    'tapOn: "بازکردن منوی اصلی"',
    'assertVisible: "فضای کاری شما"',
    'tapOn: "بازکردن پیام‌ها"',
    'assertVisible: "امنیت پرداخت و کیف پول"',
    "فعال‌سازی و آزمایش اعلان",
    "اعلان‌های AI Creative فعال شد",
    "swipe:",
  ]) assert.ok(androidFlow.includes(expected), "missing Android UI assertion: " + expected);
  assert.doesNotMatch(androidFlow, /point:|فرصت‌های درآمدی|میز تولید و پیگیری تحویل|ثبت درآمد و پرداخت‌ها/);
  const androidSmoke = readFileSync(new URL("../scripts/android-emulator-smoke.sh", import.meta.url), "utf8");
  for (const tab of ["opportunities", "tasks", "income", "home"]) {
    assert.match(androidSmoke, new RegExp("capture_tab " + tab));
  }
});
