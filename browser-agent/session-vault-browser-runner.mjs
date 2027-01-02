import { mkdir, chmod, lstat, stat, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { chromium as playwrightChromium } from "playwright";
import { encryptBrowserProfile, restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";
import { isAllowedBrowserUrl } from "./browser-url-policy.mjs";
import {
  withBrowserSessionScopeLock,
  isInteractiveBrowserScopeActive,
  markWorkerSessionCheckpointPending,
  clearWorkerSessionCheckpointPending
} from "./browser-session-scope-lock.mjs";

const MAX_PAGE_TEXT = 80_000;
const SAFE_PART = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;


// All vault readers, writers, and revocations share one owner/provider/account lock.
const withSessionLock = withBrowserSessionScopeLock;
// Retain private tmpfs profiles when an encrypted checkpoint temporarily fails.
// The next request for the same owner/provider/account retries before restoring.
const PENDING_CHECKPOINTS = new Map();

function isPrivateAddress(address) {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168 || (b === 2 && address.split(".")[2] === "0") || (b === 88 && address.split(".")[2] === "99"))) ||
      (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19 || (b === 51 && address.split(".")[2] === "100"))) ||
      (a === 203 && b === 0 && address.split(".")[2] === "113") || a >= 224;
  }
  if (version === 6) {
    const value = address.toLowerCase().split("%")[0];
    const first = Number.parseInt(value.split(":")[0] || "0", 16);
    return value === "::" || value === "::1" || value.startsWith("fc") ||
      value.startsWith("fd") || /^fe[89ab]/.test(value) || value.startsWith("ff") ||
      value.startsWith("::ffff:") || value.startsWith("64:ff9b:") ||
      first < 0x2000 || first > 0x3fff || value.startsWith("2001:db8:") ||
      value.startsWith("2001:0000:") || value.startsWith("2001:2:") ||
      value.startsWith("2001:10:") || value.startsWith("2001:20:") ||
      value.startsWith("2002:");
  }
  return true;
}

async function assertPublicHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("browser_target_host_not_public");
  }
  const literal = isIP(host);
  const addresses = literal ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(item => isPrivateAddress(item.address))) {
    throw new Error("browser_target_host_not_public");
  }
  return addresses.find(item => isIP(item.address) === 4)?.address || addresses[0].address;
}

export async function createPinnedHostResolverArgs(allowedHosts, lookupHost = lookup) {
  const rules = [];
  for (const hostname of [...new Set(allowedHosts.map(host => String(host).toLowerCase()))]) {
    const literal = isIP(hostname);
    const addresses = literal ? [{ address: hostname }] : await lookupHost(hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(item => isPrivateAddress(item.address))) {
      throw new Error("browser_target_host_not_public");
    }
    if (!literal) {
      const selected = addresses.find(item => isIP(item.address) === 4)?.address || addresses[0].address;
      rules.push("MAP " + hostname + " " + (isIP(selected) === 6 ? "[" + selected + "]" : selected));
    }
  }
  return rules.length ? ["--host-resolver-rules=" + rules.join(",")] : [];
}

function safePart(value, field) {
  if (typeof value !== "string" || !SAFE_PART.test(value)) throw new Error("invalid_session_" + field);
  return value;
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
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("unsafe_session_directory");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      try { await mkdir(current, { mode: 0o700 }); }
      catch (createError) { if (createError?.code !== "EEXIST") throw createError; }
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("unsafe_session_directory");
    }
  }
  // Shared OS runtime roots such as /dev/shm and /tmp must keep their sticky permissions.
  if (resolved !== "/dev/shm" && resolved !== "/tmp") await chmod(resolved, 0o700);
  return resolved;
}

function browserChildEnvironment() {
  const allowed = ["PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "XDG_RUNTIME_DIR", "LD_LIBRARY_PATH", "FONTCONFIG_PATH"];
  return Object.fromEntries(allowed.filter(name => typeof process.env[name] === "string").map(name => [name, process.env[name]]));
}

function sessionKeyEnv(env) {
  const keyVersion = env.CLOUD_BROWSER_SESSION_KEY_VERSION ?? "1";
  const keyName = keyVersion === "1"
    ? (env.CLOUD_BROWSER_SESSION_KEY_V1 !== undefined ? "CLOUD_BROWSER_SESSION_KEY_V1" : "CLOUD_BROWSER_SESSION_KEY")
    : /^[1-9][0-9]{0,2}$/.test(keyVersion) ? "CLOUD_BROWSER_SESSION_KEY_V" + keyVersion : "";
  const fileName = keyVersion === "1"
    ? (env.CLOUD_BROWSER_SESSION_KEY_V1_FILE || env.CLOUD_BROWSER_SESSION_KEY_FILE)
    : env["CLOUD_BROWSER_SESSION_KEY_V" + keyVersion + "_FILE"];
  return Boolean((keyName && typeof env[keyName] === "string" && env[keyName].length > 0) ||
    (typeof fileName === "string" && fileName.length > 0));
}

async function runEphemeral(command, allowedHosts, chromium) {
  const resolverArgs = await createPinnedHostResolverArgs(allowedHosts);
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", ...resolverArgs], env: browserChildEnvironment() });
  let context;
  try {
    context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
    await assertPublicHost(new URL(command.url).hostname);
    await installReadOnlyGuards(context, allowedHosts);
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(20_000);
    page.setDefaultTimeout(7_500);
    page.on("dialog", dialog => dialog.dismiss().catch(() => {}));
    page.on("popup", popup => popup.close().catch(() => {}));
    await page.goto(command.url, { waitUntil: "domcontentloaded" });
    const finalUrl = new URL(page.url());
    if (!isAllowedBrowserUrl(finalUrl, allowedHosts)) throw new Error("browser_final_host_not_allowed");
    return { ok: true, readOnly: true, content: (await page.locator("body").innerText()).slice(0, MAX_PAGE_TEXT), finalUrl: finalUrl.toString(), title: (await page.title()).slice(0, 300), steps: 1, runId: randomUUID(), sessionPersisted: false };
  } finally {
    if (context) await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

async function installReadOnlyGuards(context, allowedHosts) {
  const allowed = new Set(allowedHosts);
  await context.route("**/*", async route => {
    try {
      const url = new URL(route.request().url());
      if (!isAllowedBrowserUrl(url, allowed) || !["GET", "HEAD"].includes(route.request().method())) {
        return await route.abort("blockedbyclient");
      }
      await assertPublicHost(url.hostname);
      return await route.continue();
    } catch {
      return await route.abort("blockedbyclient");
    }
  });
}

async function discardPendingProfile(scopeKey, pending) {
  // Revocation wins over checkpointing. If Chromium cannot close yet, retain
  // the tombstoned entry so every retry deletes it instead of re-encrypting it.
  if (pending.context) {
    await pending.context.close();
    pending.context = null;
  }
  await rm(pending.profileDir, { recursive: true, force: true });
  if (PENDING_CHECKPOINTS.get(scopeKey) === pending) PENDING_CHECKPOINTS.delete(scopeKey);
  clearWorkerSessionCheckpointPending(scopeKey);
}

export async function revokeBrowserSession({ sessionRoot, ownerId, provider = "chrome", accountId = "primary" }) {
  const owner = safePart(ownerId, "owner");
  const source = safePart(provider, "provider");
  const account = safePart(accountId, "account");
  const scopeKey = [owner, source, account].join(":");
  return withSessionLock(scopeKey, async () => {
    if (isInteractiveBrowserScopeActive(scopeKey)) throw new Error("browser_session_interactive_in_progress");
    const directory = await ensurePrivateDirectory(path.join(path.resolve(sessionRoot), owner, source));
    const vaultFile = path.join(directory, account + ".session.enc");
    const pending = PENDING_CHECKPOINTS.get(scopeKey);
    let cleanupPending = false;
    if (pending) {
      pending.revoked = true;
      try { await discardPendingProfile(scopeKey, pending); }
      catch { cleanupPending = true; }
    }
    try {
      const info = await lstat(vaultFile);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error("invalid_vault_file");
      await rm(vaultFile, { force: true });
      return { revoked: true, cleanupPending };
    } catch (error) {
      if (error?.code === "ENOENT") return pending ? { revoked: true, cleanupPending } : { revoked: false, reason: "session_not_found" };
      throw error;
    }
  });
}

export function createVaultBackedBrowserRunner({
  env = process.env,
  chromium = playwrightChromium,
  now = () => Date.now(),
  encryptProfile = encryptBrowserProfile
} = {}) {
  const vaultEnv = { ...env };
  // The relay process retains the key only in this closure. Chrome and every
  // other child process inherit process.env, so remove all versioned keys first.
  if (env === process.env) {
    for (const name of Object.keys(process.env)) {
      if (/^CLOUD_BROWSER_SESSION_KEY(?:_VERSION|_V[0-9]+)?$/.test(name)) delete process.env[name];
    }
  }
  async function checkpointPendingProfile(scopeKey, pending) {
    // Explicit revocation is a tombstone: retries must discard, never re-encrypt.
    if (pending.revoked) return discardPendingProfile(scopeKey, pending);
    // A profile must never be archived while Chromium may still be writing it.
    // If close failed, retain the context handle and retry close before encryption.
    if (pending.context) {
      await pending.context.close();
      pending.context = null;
    }
    await encryptProfile({
      profileDir: pending.profileDir,
      vaultFile: pending.vaultFile,
      ownerId: pending.ownerId,
      provider: pending.provider,
      accountId: pending.accountId,
      env: pending.env
    });
    await rm(pending.profileDir, { recursive: true, force: true });
    PENDING_CHECKPOINTS.delete(scopeKey);
    clearWorkerSessionCheckpointPending(scopeKey);
  }

  async function flushPendingCheckpoints() {
    for (const [scopeKey] of [...PENDING_CHECKPOINTS.entries()]) {
      await withSessionLock(scopeKey, async () => {
        if (isInteractiveBrowserScopeActive(scopeKey)) throw new Error("browser_session_interactive_in_progress");
        const pending = PENDING_CHECKPOINTS.get(scopeKey);
        if (pending) await checkpointPendingProfile(scopeKey, pending);
      });
    }
    if (PENDING_CHECKPOINTS.size) throw new Error("browser_session_checkpoint_pending");
    return { flushed: true };
  }

  async function runBrowserCommand(command, allowedHosts) {
    if (command.browserProfileUseApproved !== true) return runEphemeral(command, allowedHosts, chromium);
    const ownerId = safePart(command.ownerId, "owner");
    const provider = safePart(command.sessionProvider || "chrome", "provider");
    const accountId = safePart(command.sessionAccountId || "primary", "account");
    const scopeKey = [ownerId, provider, accountId].join(":");
    return withSessionLock(scopeKey, async () => {
      if (isInteractiveBrowserScopeActive(scopeKey)) throw new Error("browser_session_interactive_in_progress");
      if (!sessionKeyEnv(vaultEnv)) throw new Error("browser_session_vault_key_not_configured");

      const pending = PENDING_CHECKPOINTS.get(scopeKey);
      if (pending) {
        try {
          await checkpointPendingProfile(scopeKey, pending);
        } catch {
          throw new Error("browser_session_checkpoint_pending");
        }
      }

      const sessionRoot = await ensurePrivateDirectory(vaultEnv.SELF_HOSTED_BROWSER_SESSION_DIR || "/var/lib/ai-creative-browser/sessions");
      const ownerDir = await ensurePrivateDirectory(path.join(sessionRoot, ownerId));
      const providerDir = await ensurePrivateDirectory(path.join(ownerDir, provider));
      const vaultFile = path.join(providerDir, accountId + ".session.enc");
      const runtimeBase = vaultEnv.SELF_HOSTED_BROWSER_RUNTIME_DIR || await lstat("/dev/shm").then(() => "/dev/shm").catch(() => os.tmpdir());
      const runtimeRoot = await ensurePrivateDirectory(path.join(runtimeBase, "ai-creative-browser-runtime"));
      const profileDir = path.join(runtimeRoot, randomUUID());
      const ttlMs = Number(vaultEnv.SELF_HOSTED_BROWSER_SESSION_TTL_MS || 30 * 24 * 60 * 60 * 1000);
      if (!Number.isSafeInteger(ttlMs) || ttlMs < 60_000 || ttlMs > 365 * 24 * 60 * 60 * 1000) throw new Error("browser_session_ttl_invalid");
  
      let restored = false;
      let context;
      let output;
      let checkpointError = null;
      try {
        try {
          const info = await stat(vaultFile);
          if (now() - info.mtimeMs > ttlMs) {
            await rm(vaultFile, { force: true });
            throw new Error("browser_session_expired_reauthentication_required");
          }
          await restoreBrowserProfile({ vaultFile, profileDir, ownerId, provider, accountId, env: vaultEnv });
          restored = true;
        } catch (error) {
          if (error?.code !== "ENOENT") throw error;
        }
        if (!restored) await mkdir(profileDir, { mode: 0o700 });
        const resolverArgs = await createPinnedHostResolverArgs(allowedHosts);
        context = await chromium.launchPersistentContext(profileDir, {
          headless: true, acceptDownloads: false, serviceWorkers: "block", env: browserChildEnvironment(),
          args: ["--no-sandbox", "--disable-dev-shm-usage", ...resolverArgs]
        });
        await installReadOnlyGuards(context, allowedHosts);
        const page = context.pages()[0] || await context.newPage();
        page.setDefaultNavigationTimeout(20_000);
        page.setDefaultTimeout(7_500);
        page.on("dialog", dialog => dialog.dismiss().catch(() => {}));
        page.on("popup", popup => popup.close().catch(() => {}));
        await page.goto(command.url, { waitUntil: "domcontentloaded" });
        const finalUrl = new URL(page.url());
        if (!isAllowedBrowserUrl(finalUrl, allowedHosts)) throw new Error("browser_final_host_not_allowed");
        output = {
          ok: true, readOnly: true,
          content: (await page.locator("body").innerText()).slice(0, MAX_PAGE_TEXT),
          finalUrl: finalUrl.toString(), title: (await page.title()).slice(0, 300),
          steps: 1, runId: randomUUID(), sessionPersisted: true, sessionRestored: restored
        };
      } finally {
        let contextCloseError = null;
        if (context) {
          try { await context.close(); }
          catch (error) { contextCloseError = error; }
        }
        let profileInfo;
        try { profileInfo = await lstat(profileDir); }
        catch (error) { if (error?.code !== "ENOENT") throw error; }
        if (profileInfo?.isDirectory() && !profileInfo.isSymbolicLink()) {
          if (contextCloseError) {
            // Do not archive a profile until Chromium confirms it has closed.
            // Keep the context handle so the next retry can close it first.
            PENDING_CHECKPOINTS.set(scopeKey, {
              profileDir, vaultFile, ownerId, provider, accountId, env: vaultEnv, context
            });
            markWorkerSessionCheckpointPending(scopeKey);
            checkpointError = contextCloseError;
          } else {
            try {
              await encryptProfile({ profileDir, vaultFile, ownerId, provider, accountId, env: vaultEnv });
              await rm(profileDir, { recursive: true, force: true });
              PENDING_CHECKPOINTS.delete(scopeKey);
              clearWorkerSessionCheckpointPending(scopeKey);
            } catch (error) {
              // Never delete the only remaining copy of an authenticated profile.
              // Keep it in the private runtime tmpfs and retry on the next scoped run.
              PENDING_CHECKPOINTS.set(scopeKey, { profileDir, vaultFile, ownerId, provider, accountId, env: vaultEnv });
              markWorkerSessionCheckpointPending(scopeKey);
              checkpointError = error;
            }
          }
        }
      }
      if (checkpointError) throw new Error("browser_session_checkpoint_failed");
      return output;
    });
  }

  runBrowserCommand.flushPendingCheckpoints = flushPendingCheckpoints;
  return runBrowserCommand;
}
