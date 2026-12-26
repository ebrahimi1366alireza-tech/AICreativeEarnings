#!/usr/bin/env node
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = join(root, "motor-test-results");
mkdirSync(outputDir, { recursive: true });

const ci = process.argv.includes("--ci") || process.env.CI === "true";
const timeoutMs = Number(process.env.MOTOR_TEST_TIMEOUT_MS || 20 * 60 * 1000);
const commands = [
  { name: "Changed-file test map", command: "npm", args: ["run", "test:map"] },
  { name: "TypeScript", command: "npm", args: ["run", "lint"] },
  { name: "Unit and assistant tests", command: "npm", args: ["test"] },
  { name: "Production build", command: "npm", args: ["run", "build"] },
  { name: "Browser end-to-end", command: "npm", args: ["run", "test:e2e"] },
];

const results = [];
const startedAt = new Date().toISOString();

function run(command) {
  return new Promise((resolve) => {
    const logPath = join(outputDir, command.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".log");
    const log = [];
    const child = spawn(command.command, command.args, {
      cwd: root,
      env: { ...process.env, CI: ci ? "true" : process.env.CI || "" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 10_000).unref();
    }, timeoutMs);

    const collect = (chunk) => {
      const value = chunk.toString();
      log.push(value);
      process.stdout.write(value);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("error", (error) => {
      clearTimeout(timer);
      const content = log.join("") + "\n" + error.stack + "\n";
      writeFileSync(logPath, content);
      resolve({ name: command.name, command: [command.command, ...command.args].join(" "), status: "error", exitCode: null, timedOut, durationMs: 0, log: logPath, error: error.message });
    });
    const start = Date.now();
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      writeFileSync(logPath, log.join("") + (timedOut ? "\nTimed out.\n" : ""));
      resolve({
        name: command.name,
        command: [command.command, ...command.args].join(" "),
        status: code === 0 && !timedOut ? "passed" : "failed",
        exitCode: code,
        signal,
        timedOut,
        durationMs,
        log: logPath.replace(root + "/", ""),
      });
    });
  });
}

for (const command of commands) {
  console.log("\n=== Motor Test Engine: " + command.name + " ===");
  const result = await run(command);
  results.push(result);
  console.log("=== " + result.status.toUpperCase() + ": " + command.name + " ===");
}

const report = {
  engine: "Motor Test Engine",
  version: 1,
  startedAt,
  completedAt: new Date().toISOString(),
  passed: results.filter((item) => item.status === "passed").length,
  failed: results.filter((item) => item.status !== "passed").length,
  results,
};
writeFileSync(join(outputDir, "report.json"), JSON.stringify(report, null, 2) + "\n");
const markdown = [
  "# Motor Test Engine report",
  "",
  "- Started: " + report.startedAt,
  "- Completed: " + report.completedAt,
  "- Passed: " + report.passed,
  "- Failed: " + report.failed,
  "",
  "| Suite | Result | Duration | Log |",
  "|---|---|---:|---|",
  ...results.map((item) => "| " + item.name + " | " + item.status.toUpperCase() + " | " + (item.durationMs / 1000).toFixed(1) + "s | " + item.log + " |"),
  "",
].join("\n");
writeFileSync(join(outputDir, "report.md"), markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(markdown);
process.exitCode = report.failed === 0 ? 0 : 1;
