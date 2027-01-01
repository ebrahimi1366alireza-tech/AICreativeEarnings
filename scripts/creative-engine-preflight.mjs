import { runCreativeRuntimePreflight } from "../lib/creative-engine/runtime-preflight.mjs";

const report = await runCreativeRuntimePreflight();
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (["runtime_unavailable", "configuration_incomplete"].includes(report.status)) {
  process.exitCode = 1;
}
