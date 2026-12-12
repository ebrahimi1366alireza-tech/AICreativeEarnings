import { Sandbox } from "@vercel/sandbox";

const required = ["VERCEL_TOKEN", "VERCEL_TEAM_ID", "VERCEL_PROJECT_ID"];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

const name = process.env.VERCEL_SANDBOX_NAME ?? "mcp-desktop-414127e62fcd3614-s10";
const profile = "/home/ubuntu/.chrome-cloud-headless";
const cdp = "http://127.0.0.1:9222";

const startChrome = async (sandbox) => {
  const command = [
    "set -eu",
    `mkdir -p "${profile}"`,
    `if ! curl --max-time 2 -fsS "${cdp}/json/version" >/dev/null; then`,
    "  nohup /usr/bin/google-chrome --headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu --no-first-run --no-default-browser-check --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir=\"/home/ubuntu/.chrome-cloud-headless\" about:blank >/home/ubuntu/chrome-headless.log 2>&1 </dev/null &",
    "fi",
    "for attempt in $(seq 1 20); do",
    `  if curl --max-time 2 -fsS "${cdp}/json/version" >/dev/null; then echo CHROME_READY; exit 0; fi`,
    "  sleep 1",
    "done",
    "echo CHROME_START_FAILED >&2",
    "tail -60 /home/ubuntu/chrome-headless.log >&2 || true",
    "exit 1",
  ].join("\n");

  const result = await sandbox.runCommand({ cmd: "bash", args: ["-lc", command] });
  if (result.exitCode !== 0) {
    throw new Error((await result.stderr()) || "Chrome failed to start");
  }
  return (await result.stdout()).trim();
};

const sandbox = await Sandbox.get({
  name,
  token: process.env.VERCEL_TOKEN,
  teamId: process.env.VERCEL_TEAM_ID,
  projectId: process.env.VERCEL_PROJECT_ID,
  onResume: async (resumed) => {
    console.log("Sandbox resumed; restoring headless Chrome.");
    await startChrome(resumed);
  },
});

// A command automatically resumes a stopped persistent sandbox. onResume above
// restores Chrome after the filesystem snapshot has been loaded.
const health = await sandbox.runCommand({
  cmd: "bash",
  args: ["-lc", `curl --max-time 3 -fsS "${cdp}/json/version" >/dev/null`],
});
let status;
if (health.exitCode === 0) {
  status = "already-running";
} else {
  status = "restarted";
  await startChrome(sandbox);
}

const verify = await sandbox.runCommand({
  cmd: "bash",
  args: ["-lc", `curl --max-time 3 -fsS "${cdp}/json/version" >/dev/null && echo CDP_HEALTHY`],
});
if (verify.exitCode !== 0 || !(await verify.stdout()).includes("CDP_HEALTHY")) {
  throw new Error("Cloud browser failed its post-resume CDP health check");
}
console.log(JSON.stringify({ status, sandbox: name, cdp: "healthy", profile: "persistent" }));
