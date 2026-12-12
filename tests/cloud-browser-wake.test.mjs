import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const script = await readFile(new URL("../scripts/wake-cloud-browser.mjs", import.meta.url), "utf8");
const workflow = await readFile(new URL("../.github/workflows/wake-cloud-browser.yml", import.meta.url), "utf8");

test("cloud browser recovery uses the existing named sandbox and Vercel credentials", () => {
  assert.match(script, /Sandbox\.get\(/);
  assert.match(script, /onResume:\s*async/);
  assert.match(script, /process\.env\.VERCEL_TOKEN/);
  assert.match(script, /mcp-desktop-414127e62fcd3614-s10/);
});

test("cloud browser recovery restores Chrome without replacing its persistent profile", () => {
  assert.match(script, /\.chrome-cloud-headless/);
  assert.match(script, /remote-debugging-address=127\.0\.0\.1/);
  assert.match(script, /remote-debugging-port=9222/);
  assert.match(script, /CDP_HEALTHY/);
});

test("external recovery is scheduled every 15 minutes and does not print credentials", () => {
  assert.match(workflow, /cron:\s*"\*\/15 \* \* \* \*"/);
  assert.match(workflow, /secrets\.VERCEL_TOKEN/);
  assert.doesNotMatch(script, /console\.log\([^\n]*VERCEL_TOKEN/);
});
