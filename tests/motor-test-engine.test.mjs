import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const runner = readFileSync(new URL("../scripts/motor-test-engine.mjs", import.meta.url), "utf8");
const workflow = readFileSync(new URL("../.github/workflows/motor-test-engine.yml", import.meta.url), "utf8");
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const testMap = JSON.parse(readFileSync(new URL("../test-map.json", import.meta.url), "utf8"));
const androidSmoke = readFileSync(new URL("../scripts/android-emulator-smoke.sh", import.meta.url), "utf8");

test("Motor Test Engine runs mapping, type, unit, production and browser suites in order", () => {
  const suites = [
    'args: ["run", "test:map"]',
    'args: ["run", "lint"]',
    'args: ["test"]',
    'args: ["run", "build"]',
    'args: ["run", "test:e2e"]',
  ];
  let previousIndex = -1;
  for (const expected of suites) {
    const index = runner.indexOf(expected);
    assert.ok(index > previousIndex, "missing or out-of-order suite: " + expected);
    previousIndex = index;
  }
});

test("Motor Test Engine exposes local and CI commands", () => {
  assert.equal(packageJson.scripts["motor:test"], "node scripts/motor-test-engine.mjs");
  assert.equal(packageJson.scripts["motor:test:ci"], "node scripts/motor-test-engine.mjs --ci");
  assert.equal(typeof packageJson.scripts["test:e2e"], "string");
  assert.equal(typeof packageJson.scripts["test:map"], "string");
});

test("Motor Test Engine has bounded execution and machine-readable reports", () => {
  assert.match(runner, /MOTOR_TEST_TIMEOUT_MS/);
  assert.match(runner, /SIGTERM/);
  assert.match(runner, /SIGKILL/);
  assert.match(runner, /report\.json/);
  assert.match(runner, /report\.md/);
  assert.match(runner, /GITHUB_STEP_SUMMARY/);
  assert.match(runner, /process\.exitCode = report\.failed === 0 \? 0 : 1/);
});

test("Motor Test Engine CI runs independently of legacy Android UI automation", () => {
  assert.ok(workflow.includes("npm run motor:test:ci"));
  assert.ok(workflow.includes("actions/upload-artifact@v4"));
  assert.ok(workflow.includes("workflow_dispatch:"));
  assert.doesNotMatch(workflow, /maestro|adb\s/);
  assert.doesNotMatch(packageJson.scripts["test:android:ui"] || "", /.+/);
  assert.ok(!workflow.includes("maestro/"));
  assert.ok(!testMap.rules.some((rule) => rule.pattern.includes("maestro") || rule.tests.some((item) => item.startsWith("maestro/"))));
  assert.ok(!testMap.ignored.some((pattern) => pattern.includes("maestro")));
});

test("Android native smoke remains a separate advisory check", () => {
  for (const tab of ["opportunities", "tasks", "income", "home"]) {
    assert.match(androidSmoke, new RegExp("capture_tab " + tab));
  }
});
