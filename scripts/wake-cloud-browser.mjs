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
    // A persistent Vercel snapshot can retain Singleton* files from the old VM.
    // Remove them only when no Chrome process exists in this resumed VM.
    "  if ps -eo comm= | grep -Eq '^(chrome|google-chrome)$'; then",
    "    echo CHROME_PROCESS_EXISTS_BUT_CDP_UNAVAILABLE >&2",
    "    ps -eo pid=,comm=,args= | grep -E '(^|/)(chrome|google-chrome)( |$)' | head -30 >&2 || true",
    "    exit 1",
    "  fi",
    `  find "${profile}" -maxdepth 1 -type s -name 'Singleton*' -delete`,
    `  find "${profile}" -maxdepth 1 -type l -name 'Singleton*' -delete`,
    `  find "${profile}" -maxdepth 1 -type f -name 'Singleton*' -delete`,
    "  nohup /usr/bin/google-chrome --headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu --no-first-run --no-default-browser-check --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir=/home/ubuntu/.chrome-cloud-headless about:blank >/home/ubuntu/chrome-headless.log 2>&1 </dev/null &",
    "fi",
    "for attempt in $(seq 1 25); do",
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

// Preserve the existing browser profile snapshot without starting a billable VM.
// Hobby includes 15 GB of snapshot storage; the current project snapshots were
// read-only checked at about 7.4 GB total, including this 4.9 GB snapshot.
const retention = sandbox.keepLastSnapshots;
const retentionNeedsUpdate =
  sandbox.snapshotExpiration !== 0 ||
  retention?.count !== 1 ||
  retention?.expiration !== 0 ||
  retention?.deleteEvicted !== true;
if (retentionNeedsUpdate) {
  await sandbox.update({
    snapshotExpiration: 0,
    keepLastSnapshots: { count: 1, expiration: 0, deleteEvicted: true }
  });
}

const resumeAfter = Date.parse(process.env.VERCEL_SANDBOX_RESUME_AFTER ?? "2027-01-01T00:00:00.000Z");
if (!Number.isFinite(resumeAfter)) throw new Error("VERCEL_SANDBOX_RESUME_AFTER must be a valid ISO timestamp");

const readCurrentSnapshot = async (snapshotId) => {
  if (!snapshotId) return null;
  const url = new URL(`https://api.vercel.com/v2/sandboxes/snapshots/${encodeURIComponent(snapshotId)}`);
  url.searchParams.set("teamId", process.env.VERCEL_TEAM_ID);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}` }
  });
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw new Error(`Snapshot metadata request failed: HTTP ${response.status}`);
  const payload = await response.json();
  return payload.snapshot ?? payload.result?.snapshot ?? payload;
};

const currentSnapshot = await readCurrentSnapshot(sandbox.currentSnapshotId);
const currentSnapshotExpiresAt = Number.isFinite(Number(currentSnapshot?.expiresAt))
  ? Number(currentSnapshot.expiresAt)
  : null;
const currentSnapshotExpired = !currentSnapshot ||
  currentSnapshot.status !== "created" ||
  (currentSnapshotExpiresAt !== null && currentSnapshotExpiresAt <= Date.now());
const currentSnapshotExpiresBeforeReset = !currentSnapshotExpired &&
  currentSnapshotExpiresAt !== null &&
  currentSnapshotExpiresAt < resumeAfter;

if (currentSnapshotExpired) {
  console.log(JSON.stringify({
    status: "current-browser-snapshot-unavailable",
    resumeAfter: new Date(resumeAfter).toISOString(),
    futureSnapshotRetention: "no-expiration",
    currentSnapshotId: sandbox.currentSnapshotId ?? null,
    sandbox: name
  }));
  process.exit(0);
}

if (Date.now() < resumeAfter) {
  console.log(JSON.stringify({
    status: currentSnapshotExpiresBeforeReset
      ? "snapshot-expires-before-free-quota-reset"
      : "resume-deferred-until-free-quota-reset",
    resumeAfter: new Date(resumeAfter).toISOString(),
    currentSnapshotExpiresAt: currentSnapshotExpiresAt === null
      ? null
      : new Date(currentSnapshotExpiresAt).toISOString(),
    futureSnapshotRetention: "no-expiration",
    currentSnapshotPreservedUntilReset: !currentSnapshotExpiresBeforeReset,
    sandbox: name
  }));
  process.exit(0);
}

// Commands automatically resume a stopped persistent sandbox. onResume restores
// Chrome after the snapshot is loaded, including recovery from stale VM lockfiles.
let health;
try {
  health = await sandbox.runCommand({
    cmd: "bash",
    args: ["-lc", `curl --max-time 3 -fsS "${cdp}/json/version" >/dev/null`],
  });
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/402|payment_required|Hobby plan usage limit exceeded/i.test(message)) {
    console.log(JSON.stringify({
      status: "resume-blocked-by-hobby-usage-cap",
      resumeAfter: new Date(resumeAfter).toISOString(),
      snapshotRetention: "no-expiration",
      sandbox: name
    }));
    process.exit(0);
  }
  throw error;
}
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
