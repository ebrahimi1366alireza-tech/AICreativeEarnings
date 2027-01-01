import { readFile } from "node:fs/promises";
import { classifyAndroidAnrOverlay } from "../lib/android-anr-overlay.mjs";

const [uiPath, logcatPath, packageId] = process.argv.slice(2);
if (!uiPath || !logcatPath) throw new Error("Usage: node scripts/android-anr-overlay-check.mjs <ui.xml> <logcat.txt> [package]");
const [uiXml, logcat] = await Promise.all([
  readFile(uiPath, "utf8"),
  readFile(logcatPath, "utf8")
]);
const result = classifyAndroidAnrOverlay({ uiXml, logcat, packageId });
process.stdout.write(JSON.stringify(result) + "\n");
if (result.status === "launcher_only") process.exitCode = 2;
else if (result.status !== "clear") process.exitCode = 1;
