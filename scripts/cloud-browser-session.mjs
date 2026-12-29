import { chmod, lstat, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { encryptBrowserProfile, restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";

const mode = process.argv[2];
const profileDir = path.resolve(process.env.CLOUD_BROWSER_PROFILE_DIR || "/tmp/ai-creative-cloud-desktop/chrome-profile");
const sessionRoot = path.resolve(process.env.CLOUD_BROWSER_SESSION_DIR || "/workspaces/.cloud-browser-sessions");
const ownerId = process.env.CLOUD_BROWSER_OWNER_ID || process.env.CODESPACE_NAME;
const provider = process.env.CLOUD_BROWSER_PROVIDER || "chrome";
const accountId = process.env.CLOUD_BROWSER_ACCOUNT_ID || "primary";
const keyVersion = process.env.CLOUD_BROWSER_SESSION_KEY_VERSION ?? "1";
const keyName = keyVersion === "1"
  ? (process.env.CLOUD_BROWSER_SESSION_KEY_V1 !== undefined ? "CLOUD_BROWSER_SESSION_KEY_V1" : "CLOUD_BROWSER_SESSION_KEY")
  : /^[1-9][0-9]{0,2}$/.test(keyVersion) ? `CLOUD_BROWSER_SESSION_KEY_V${keyVersion}` : "";
const activeKey = keyName ? process.env[keyName] : undefined;
const anyKeyConfigured = Boolean(process.env.CLOUD_BROWSER_SESSION_KEY || process.env.CLOUD_BROWSER_SESSION_KEY_V1) ||
  Object.keys(process.env).some(name => /^CLOUD_BROWSER_SESSION_KEY_V[0-9]+$/.test(name));
if (ownerId && anyKeyConfigured && !activeKey) {
  throw new Error("active_session_key_version_not_configured");
}
const configured = Boolean(ownerId && activeKey);

function safePart(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)) {
    throw new Error("invalid_session_scope");
  }
  return value;
}

async function vaultExists(file) {
  try {
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("invalid_vault_file");
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

async function profileExists(directory) {
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("invalid_profile_directory");
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

async function ensurePrivateDirectory(directory) {
  const resolved = path.resolve(directory);
  const parsed = path.parse(resolved);
  const segments = resolved.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("invalid_session_directory");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      try {
        await mkdir(current, { mode: 0o700 });
      } catch (createError) {
        if (createError?.code !== "EEXIST") throw createError;
      }
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("invalid_session_directory");
    }
  }
  await chmod(resolved, 0o700);
}

if (!["restore", "checkpoint", "save"].includes(mode)) {
  throw new Error("usage: cloud-browser-session.mjs restore|checkpoint|save");
}

if (!configured) {
  if (mode === "restore") await ensurePrivateDirectory(path.dirname(profileDir));
  if (mode === "restore") await mkdir(profileDir, { mode: 0o700 });
  if (mode === "save") await rm(profileDir, { recursive: true, force: true });
  process.stdout.write("Browser session persistence is not configured; using an ephemeral profile.\n");
} else {
  const relativeRoot = path.relative("/workspaces", sessionRoot);
  if (!relativeRoot || relativeRoot.startsWith("..") || path.isAbsolute(relativeRoot)) {
    throw new Error("session_vault_must_be_inside_persistent_workspace");
  }

  const ownerDir = path.join(sessionRoot, safePart(ownerId));
  const scope = path.join(ownerDir, safePart(provider));
  await ensurePrivateDirectory(sessionRoot);
  await ensurePrivateDirectory(ownerDir);
  await ensurePrivateDirectory(scope);
  const vaultFile = path.join(scope, `${safePart(accountId)}.session.enc`);

  if (mode === "restore") {
    await ensurePrivateDirectory(path.dirname(profileDir));
    // Never delete an existing runtime profile before a restore succeeds.
    // A stale/occupied target is a hard error, avoiding loss of recoverable state.
    if (await profileExists(profileDir)) {
      throw new Error("restore_target_already_exists");
    }
    if (await vaultExists(vaultFile)) {
      await restoreBrowserProfile({ vaultFile, profileDir, ownerId, provider, accountId });
      process.stdout.write("Encrypted browser session restored.\n");
    } else {
      await mkdir(profileDir, { recursive: true, mode: 0o700 });
      process.stdout.write("No saved browser session exists; starting a new isolated profile.\n");
    }
  } else if (await profileExists(profileDir)) {
    await encryptBrowserProfile({ profileDir, vaultFile, ownerId, provider, accountId });
    if (mode === "save") {
      await rm(profileDir, { recursive: true, force: true });
      process.stdout.write("Browser session encrypted and saved; runtime profile removed.\n");
    } else {
      process.stdout.write("Encrypted browser checkpoint saved; runtime profile retained.\n");
    }
  }
}
