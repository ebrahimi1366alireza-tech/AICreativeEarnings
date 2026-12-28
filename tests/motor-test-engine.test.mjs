import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const runner = readFileSync(new URL("../scripts/motor-test-engine.mjs", import.meta.url), "utf8");
const mappingScript = resolve("scripts/check-test-map.mjs");
const workflow = readFileSync(new URL("../.github/workflows/motor-test-engine.yml", import.meta.url), "utf8");
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const testMap = JSON.parse(readFileSync(new URL("../test-map.json", import.meta.url), "utf8"));
const androidSmoke = readFileSync(new URL("../scripts/android-emulator-smoke.sh", import.meta.url), "utf8");

function createGitFixture({ unmapped = false, duplicateRuleMissingTest = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "motor-test-map-"));
  const git = (args) => execFileSync("git", args, { cwd: directory, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  mkdirSync(join(directory, "src"), { recursive: true });
  mkdirSync(join(directory, "tests"), { recursive: true });
  writeFileSync(join(directory, "src", "app.mjs"), "export const version = 1;\n");
  writeFileSync(join(directory, "tests", "app.test.mjs"), "import test from 'node:test';\n");
  const rules = [{ pattern: "^src/.*\\.mjs$", tests: ["tests/app.test.mjs"] }];
  if (duplicateRuleMissingTest) {
    rules.push({ pattern: "^src/.*\\.mjs$", tests: ["tests/missing-extra.test.mjs"] });
  }
  writeFileSync(join(directory, "test-map.json"), JSON.stringify({ rules, ignored: [] }));
  git(["init", "-b", "main"]);
  git(["config", "user.email", "motor-test@example.test"]);
  git(["config", "user.name", "Motor Test"]);
  git(["add", "."]);
  git(["commit", "-m", "base"]);
  const base = git(["rev-parse", "HEAD"]).trim();
  writeFileSync(join(directory, "src", "app.mjs"), "export const version = 2;\n");
  if (unmapped) writeFileSync(join(directory, "src", "unmapped.ts"), "export {}\n");
  git(["add", "."]);
  git(["commit", "-m", "change"]);
  const head = git(["rev-parse", "HEAD"]).trim();
  return { directory, base, head };
}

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
  assert.ok(runner.includes("report.json"));
  assert.ok(runner.includes("report.md"));
  assert.match(runner, /GITHUB_STEP_SUMMARY/);
  assert.ok(runner.includes("process.exitCode = report.failed === 0 ? 0 : 1"));
});

test("Motor Test Engine CI runs independently of legacy Android UI automation and fetches git history", () => {
  assert.ok(workflow.includes("npm run motor:test:ci"));
  assert.ok(workflow.includes("actions/upload-artifact@v4"));
  assert.ok(workflow.includes("workflow_dispatch:"));
  const pullRequestPaths = workflow.split("  pull_request:\n")[1]?.split("\n\nconcurrency:")[0] || "";
  assert.ok(pullRequestPaths.includes("\".github/workflows/motor-test-engine.yml\""));
  assert.match(workflow, /fetch-depth: 0/);
  assert.match(workflow, /TEST_MAP_BASE_SHA:/);
  assert.match(workflow, /TEST_MAP_HEAD_SHA:/);
  assert.ok(!workflow.includes("maestro") && !workflow.includes("adb "));
  assert.doesNotMatch(packageJson.scripts["test:android:ui"] || "", /.+/);
  assert.ok(!workflow.includes("maestro/"));
  assert.ok(!testMap.rules.some((rule) => rule.pattern.includes("maestro") || rule.tests.some((item) => item.startsWith("maestro/"))));
  assert.ok(!testMap.ignored.some((pattern) => pattern.includes("maestro")));
});

test("test-map manifest has valid patterns and every referenced test file exists", () => {
  for (const rule of testMap.rules) {
    assert.doesNotThrow(() => new RegExp(rule.pattern), "invalid test-map pattern: " + rule.pattern);
    assert.ok(Array.isArray(rule.tests) && rule.tests.length > 0, "test-map rule has no tests: " + rule.pattern);
    for (const testFile of rule.tests) {
      assert.ok(existsSync(resolve(testFile)), "test-map references a missing test file: " + testFile);
    }
  }
  for (const pattern of testMap.ignored) assert.doesNotThrow(() => new RegExp(pattern), "invalid ignore pattern: " + pattern);
});
test("changed-file mapping falls back to HEAD parent instead of silently skipping", () => {
  const fixture = createGitFixture();
  try {
    const result = spawnSync(process.execPath, [mappingScript], {
      cwd: fixture.directory,
      encoding: "utf8",
      env: { ...process.env, TEST_MAP_BASE_SHA: "", TEST_MAP_HEAD_SHA: fixture.head, GITHUB_SHA: "" }
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /using the checked-out commit's parent/);
    assert.match(result.stdout, /passed for 1 changed file/);
    assert.doesNotMatch(result.stdout, /skipped/);
  } finally {
    rmSync(fixture.directory, { recursive: true, force: true });
  }
});

test("changed-file mapping fails when an implementation file has no test rule", () => {
  const fixture = createGitFixture({ unmapped: true });
  try {
    const result = spawnSync(process.execPath, [mappingScript], {
      cwd: fixture.directory,
      encoding: "utf8",
      env: { ...process.env, TEST_MAP_BASE_SHA: fixture.base, TEST_MAP_HEAD_SHA: fixture.head, GITHUB_SHA: "" }
    });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes("src/unmapped.ts: no test-map rule"));
  } finally {
    rmSync(fixture.directory, { recursive: true, force: true });
  }
});

test("changed-file mapping validates tests from every matching rule", () => {
  const fixture = createGitFixture({ duplicateRuleMissingTest: true });
  try {
    const result = spawnSync(process.execPath, [mappingScript], {
      cwd: fixture.directory,
      encoding: "utf8",
      env: { ...process.env, TEST_MAP_BASE_SHA: fixture.base, TEST_MAP_HEAD_SHA: fixture.head, GITHUB_SHA: "" }
    });
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes("mapped test file is missing: tests/missing-extra.test.mjs"));
  } finally {
    rmSync(fixture.directory, { recursive: true, force: true });
  }
});
test("Android native smoke remains a separate advisory check", () => {
  for (const tab of ["opportunities", "tasks", "income", "home"]) {
    assert.match(androidSmoke, new RegExp("capture_tab " + tab));
  }
});
