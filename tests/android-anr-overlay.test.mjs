import test from "node:test";
import assert from "node:assert/strict";
import { classifyAndroidAnrOverlay } from "../lib/android-anr-overlay.mjs";

const launcherDialog = '<node text="Quickstep isn\'t responding"/><node text="Close app"/><node text="Wait"/>';

test("recognizes a transient Quickstep launcher ANR separately from the app", () => {
  const result = classifyAndroidAnrOverlay({
    uiXml: launcherDialog,
    logcat: "E/ActivityManager: ANR in com.android.launcher3 (com.android.launcher3/.QuickstepLauncher)"
  });
  assert.deepEqual(result, { status: "launcher_only", anrPackages: ["com.android.launcher3"] });
});

test("fails when the CreativeOps app itself has an ANR", () => {
  const result = classifyAndroidAnrOverlay({
    uiXml: '<node text="Application Not Responding: com.aicreativeearnings.app"/>',
    logcat: "E/ActivityManager: ANR in com.aicreativeearnings.app"
  });
  assert.equal(result.status, "app_anr");
});

test("fails closed when an ANR overlay cannot be attributed to the launcher", () => {
  const result = classifyAndroidAnrOverlay({
    uiXml: '<node text="Application Not Responding"/>',
    logcat: "E/ActivityManager: ANR in com.android.systemui"
  });
  assert.equal(result.status, "unknown_anr");
});

test("does not invent an ANR when no system dialog is present", () => {
  assert.deepEqual(classifyAndroidAnrOverlay({ uiXml: "<hierarchy/>", logcat: "" }), {
    status: "clear", anrPackages: []
  });
});

import { readFileSync } from "node:fs";

test("emulator smoke recovers only the attributed launcher overlay and rechecks the UI", () => {
  const script = readFileSync(new URL("../scripts/android-emulator-smoke.sh", import.meta.url), "utf8");
  assert.match(script, /android-anr-overlay-check\.mjs/);
  assert.match(script, /ANR_CHECK_STATUS.*-eq 2/);
  assert.match(script, /input tap 540 1059/);
  assert.match(script, /ui-hierarchy\.xml.*android-logcat\.txt/);
  assert.match(script, /ANR_CHECK_STATUS.*-ne 0/);
  assert.match(script, /app or unattributed ANR dialog/);
});
