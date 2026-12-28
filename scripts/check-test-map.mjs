import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

let base = process.env.TEST_MAP_BASE_SHA;
const head = process.env.TEST_MAP_HEAD_SHA || process.env.GITHUB_SHA || "HEAD";

if (!base || /^0+$/.test(base)) {
  // Push events normally provide github.event.before. For manual runs and
  // initial-push payloads, compare the checked-out commit with its parent.
  try {
    base = execFileSync("git", ["rev-parse", "HEAD^"], { encoding: "utf8" }).trim();
    console.log("Test map: using the checked-out commit's parent as the comparison base.");
  } catch (error) {
    console.error("Unable to determine a comparison base for test mapping:", error.message);
    process.exit(1);
  }
}

let changed;
try {
  changed = execFileSync("git", ["diff", "--name-only", base, head], { encoding: "utf8" })
    .split("\n").map((value) => value.trim()).filter(Boolean);
} catch (error) {
  console.error("Unable to compute changed files for test mapping:", error.message);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync("test-map.json", "utf8"));
const rules = manifest.rules.map((rule) => ({ ...rule, regex: new RegExp(rule.pattern) }));
const ignored = manifest.ignored.map((pattern) => new RegExp(pattern));
const failures = [];

for (const file of changed) {
  // Removed files do not introduce implementation that needs test coverage.
  try {
    execFileSync("git", ["cat-file", "-e", head + ":" + file], { stdio: "ignore" });
  } catch {
    continue;
  }
  if (ignored.some((pattern) => pattern.test(file))) continue;
  const matchingRules = rules.filter((candidate) => candidate.regex.test(file));
  if (!matchingRules.length) {
    failures.push(`${file}: no test-map rule. Add an explicit mapping or a documented ignore.`);
    continue;
  }
  // Merge all matching entries so duplicate rules cannot hide required tests.
  const requiredTests = new Set(matchingRules.flatMap((rule) => rule.tests));
  for (const testFile of requiredTests) {
    if (!existsSync(testFile)) failures.push(`${file}: mapped test file is missing: ${testFile}`);
  }
}

if (failures.length) {
  console.error("Test mapping check failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Test mapping check passed for ${changed.length} changed file(s).`);
