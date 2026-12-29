import { access, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { encryptBrowserProfile, restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";

const mode = process.argv[2];
const profileDir = path.resolve(process.env.CLOUD_BROWSER_PROFILE_DIR || "/tmp/ai-creative-cloud-desktop/chrome-profile");
const sessionRoot = path.resolve(process.env.CLOUD_BROWSER_SESSION_DIR || "/workspaces/.cloud-browser-sessions");
const ownerId = process.env.CLOUD_BROWSER_OWNER_ID;
const provider = process.env.CLOUD_BROWSER_PROVIDER;
const accountId = process.env.CLOUD_BROWSER_ACCOUNT_ID;
const configured = Boolean(ownerId && provider && accountId && process.env.CLOUD_BROWSER_SESSION_KEY);

function safePart(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)) {
    throw new Error("invalid_session_scope");
  }
  return value;
}

async function exists(file) {
  try { await access(file); return true; } catch { return false; }
}

if (!["restore", "save"].includes(mode)) throw new Error("usage: cloud-browser-session.mjs restore|save");

if (!configured) {
  if (mode === "restore") await mkdir(profileDir, { recursive: true, mode: 0o700 });
  if (mode === "save") await rm(profileDir, { recursive: true, force: true });
  process.stdout.write("Browser session persistence is not configured; using an ephemeral profile.\n");
} else {
  const scope = path.join(sessionRoot, safePart(ownerId), safePart(provider));
  const vaultFile = path.join(scope, `${safePart(accountId)}.session.enc`);
  if (mode === "restore") {
    await mkdir(path.dirname(profileDir), { recursive: true, mode: 0o700 });
    await rm(profileDir, { recursive: true, force: true });
    if (await exists(vaultFile)) {
      await restoreBrowserProfile({ vaultFile, profileDir, ownerId, provider, accountId });
      process.stdout.write("Encrypted browser session restored.\n");
    } else {
      await mkdir(profileDir, { recursive: true, mode: 0o700 });
      process.stdout.write("No saved browser session exists; starting a new isolated profile.\n");
    }
  } else {
    if (await exists(profileDir)) {
      await encryptBrowserProfile({ profileDir, vaultFile, ownerId, provider, accountId });
      await rm(profileDir, { recursive: true, force: true });
      process.stdout.write("Browser session encrypted and saved.\n");
    }
  }
}
