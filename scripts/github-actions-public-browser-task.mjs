import { appendFile } from "node:fs/promises";
import { isIP } from "node:net";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createVaultBackedBrowserRunner } from "../browser-agent/session-vault-browser-runner.mjs";

const MAX_ALLOWED_HOSTS = 20;
const MAX_SUMMARY_CHARS = 12_000;

function isValidPublicHostname(host) {
  if (!host || host.length > 253 || isIP(host) || host === "localhost" ||
      host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") ||
      host.endsWith(".invalid") || host.endsWith(".example")) return false;
  return host.split(".").every(label =>
    label.length > 0 && label.length <= 63 &&
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  );
}

export function parsePublicBrowserTaskInput({ urlValue, allowedHostsValue }) {
  let target;
  try {
    target = new URL(String(urlValue || ""));
  } catch {
    throw new Error("BROWSER_TASK_URL must be a valid absolute URL");
  }
  if (target.protocol !== "https:" || target.username || target.password ||
      (target.port && target.port !== "443") || target.search || target.hash) {
    throw new Error("BROWSER_TASK_URL must be a public HTTPS URL without credentials, query, or fragment");
  }

  const rawHosts = String(allowedHostsValue || "").split(",").map(value => value.trim().toLowerCase());
  if (!rawHosts.length || rawHosts.length > MAX_ALLOWED_HOSTS ||
      rawHosts.some(host => !isValidPublicHostname(host))) {
    throw new Error("BROWSER_ALLOWED_HOSTS must contain 1 to 20 exact public hostnames");
  }
  const allowedHosts = [...new Set(rawHosts)];
  if (!allowedHosts.includes(target.hostname.toLowerCase())) {
    throw new Error("BROWSER_TASK_URL host must be included in BROWSER_ALLOWED_HOSTS");
  }
  return { url: target.toString(), allowedHosts };
}

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export async function runPublicBrowserTask({
  urlValue = process.env.BROWSER_TASK_URL,
  allowedHostsValue = process.env.BROWSER_ALLOWED_HOSTS,
  runnerFactory = createVaultBackedBrowserRunner
} = {}) {
  const task = parsePublicBrowserTaskInput({ urlValue, allowedHostsValue });
  // Deliberately use the runner's ephemeral branch. No owner profile, session
  // vault, browser cookies, secrets, downloads, or non-GET/HEAD requests.
  const runBrowserCommand = runnerFactory({ env: {} });
  const result = await runBrowserCommand({ url: task.url, browserProfileUseApproved: false }, task.allowedHosts);
  if (result?.ok !== true || result.readOnly !== true || result.sessionPersisted !== false) {
    throw new Error("ephemeral_browser_task_failed_read_only_validation");
  }

  const body = String(result.content || "").slice(0, MAX_SUMMARY_CHARS);
  const finalUrl = new URL(result.finalUrl);
  const summary = [
    "## Ephemeral public browser task",
    "",
    "- Status: PASS",
    "- Mode: temporary GitHub-hosted runner; no saved profile or cookies",
    "- Target: https://" + finalUrl.host + finalUrl.pathname,
    "- Title: " + escapeHtml(result.title || "(untitled)"),
    "- Extracted text: " + String(body.length) + " characters (maximum " + MAX_SUMMARY_CHARS + ")",
    "",
    "<pre>",
    escapeHtml(body),
    "</pre>",
    ""
  ].join("\n");

  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary, "utf8");
  process.stdout.write(JSON.stringify({
    status: "PASS",
    mode: "ephemeral-public-read-only",
    targetHost: finalUrl.hostname,
    title: String(result.title || "").slice(0, 200),
    extractedCharacters: body.length
  }) + "\n");
  return { status: "PASS", targetHost: finalUrl.hostname, extractedCharacters: body.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runPublicBrowserTask().catch(error => {
    process.stderr.write("Public browser task failed: " + String(error?.message || "unknown_error") + "\n");
    process.exitCode = 1;
  });
}
