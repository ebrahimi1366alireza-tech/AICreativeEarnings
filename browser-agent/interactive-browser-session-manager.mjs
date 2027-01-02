import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { chmod, lstat, mkdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium as playwrightChromium } from "playwright";
import { createPinnedHostResolverArgs } from "./session-vault-browser-runner.mjs";
import { encryptBrowserProfile, restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";
import {
  withBrowserSessionScopeLock,
  markInteractiveBrowserScopeActive,
  clearInteractiveBrowserScopeActive,
  isWorkerSessionCheckpointPending
} from "./browser-session-scope-lock.mjs";

const OWNER = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PART = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const TICKET = /^[A-Za-z0-9_-]{40,64}$/;
const DEFAULT_TTL_MS = 10 * 60_000;
const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024;
const START_URLS = Object.freeze({ instagram: "https://www.instagram.com/" });
const INPUT_KEYS = new Set(["Enter", "Tab", "Escape", "Backspace", "Delete", "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "Shift", "Control", "Alt"]);
const START_LOCKS = new Map();

async function withScopeLock(key, operation) {
  const previous = START_LOCKS.get(key) || Promise.resolve();
  let release;
  const current = new Promise(resolveRelease => { release = resolveRelease; });
  START_LOCKS.set(key, current);
  await previous;
  try { return await operation(); }
  finally {
    release();
    if (START_LOCKS.get(key) === current) START_LOCKS.delete(key);
  }
}

function digest(value) {
  return createHash("sha256").update(value, "utf8").digest();
}

function scopePart(value, field) {
  if (typeof value !== "string" || !PART.test(value)) throw new Error("interactive_browser_" + field + "_invalid");
  return value;
}

function validateOwner(ownerId) {
  if (typeof ownerId !== "string" || !OWNER.test(ownerId)) throw new Error("interactive_browser_owner_invalid");
  return ownerId;
}

function allowedHostList(env) {
  const values = String(env.SELF_HOSTED_BROWSER_ALLOWED_HOSTS || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  const hosts = [...new Set(values)];
  if (!hosts.length || hosts.some(host => !/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) || host.includes(".."))) {
    throw new Error("interactive_browser_host_allowlist_invalid");
  }
  return hosts;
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
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("interactive_browser_unsafe_directory");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      try { await mkdir(current, { mode: 0o700 }); }
      catch (createError) { if (createError?.code !== "EEXIST") throw createError; }
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("interactive_browser_unsafe_directory");
    }
  }
  await chmod(resolved, 0o700);
  return resolved;
}

function sessionKeyConfigured(env) {
  const version = env.CLOUD_BROWSER_SESSION_KEY_VERSION ?? "1";
  const name = version === "1"
    ? (env.CLOUD_BROWSER_SESSION_KEY_V1 !== undefined ? "CLOUD_BROWSER_SESSION_KEY_V1" : "CLOUD_BROWSER_SESSION_KEY")
    : /^[1-9][0-9]{0,2}$/.test(version) ? "CLOUD_BROWSER_SESSION_KEY_V" + version : "";
  const keyFile = version === "1"
    ? (env.CLOUD_BROWSER_SESSION_KEY_V1_FILE || env.CLOUD_BROWSER_SESSION_KEY_FILE)
    : env["CLOUD_BROWSER_SESSION_KEY_V" + version + "_FILE"];
  return Boolean((name && typeof env[name] === "string" && env[name].length > 0) ||
    (typeof keyFile === "string" && keyFile.length > 0));
}

function validTicket(candidate, expectedDigest) {
  if (typeof candidate !== "string" || !TICKET.test(candidate)) return false;
  const actual = digest(candidate);
  return actual.length === expectedDigest.length && timingSafeEqual(actual, expectedDigest);
}

function browserChildEnvironment() {
  const allowed = ["PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "XDG_RUNTIME_DIR", "LD_LIBRARY_PATH", "FONTCONFIG_PATH"];
  return Object.fromEntries(allowed.filter(name => typeof process.env[name] === "string").map(name => [name, process.env[name]]));
}

export function createInteractiveBrowserSessionManager({
  env = process.env,
  chromium = playwrightChromium,
  now = () => Date.now(),
  hostResolver = createPinnedHostResolverArgs,
  encryptProfile = encryptBrowserProfile,
  setTimer = setTimeout,
  clearTimer = clearTimeout
} = {}) {
  const sessions = new Map();
  const scopes = new Map();
  const PENDING_STARTUP_CHECKPOINTS = new Map();
  const vaultEnv = { ...env };
  const ttlMs = Number(env.SELF_HOSTED_BROWSER_ONBOARDING_TTL_MS || DEFAULT_TTL_MS);
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 60_000 || ttlMs > 15 * 60_000) {
    throw new Error("interactive_browser_ttl_invalid");
  }
  const vaultTtlMs = Number(env.SELF_HOSTED_BROWSER_SESSION_TTL_MS || 30 * 24 * 60 * 60 * 1000);
  if (!Number.isSafeInteger(vaultTtlMs) || vaultTtlMs < 60_000 || vaultTtlMs > 365 * 24 * 60 * 60 * 1000) {
    throw new Error("interactive_browser_vault_ttl_invalid");
  }

  function authorize({ ownerId, sessionId, ticket }) {
    validateOwner(ownerId);
    if (typeof sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(sessionId)) throw new Error("interactive_browser_session_invalid");
    const session = sessions.get(sessionId);
    if (!session || session.ownerId !== ownerId || !validTicket(ticket, session.ticketDigest) || session.expiresAt <= now()) {
      throw new Error("interactive_browser_session_unauthorized");
    }
    return session;
  }

  async function capture(session) {
    const page = session.page && !session.page.isClosed() ? session.page : session.context.pages()[0] || await session.context.newPage();
    session.page = page;
    const screenshot = await page.screenshot({ type: "jpeg", quality: 68, fullPage: false, animations: "disabled", timeout: 10_000 });
    if (!Buffer.isBuffer(screenshot) || screenshot.length < 100 || screenshot.length > MAX_SCREENSHOT_BYTES) {
      throw new Error("interactive_browser_screenshot_invalid");
    }
    return { mimeType: "image/jpeg", imageBase64: screenshot.toString("base64"), capturedAt: now() };
  }

  async function persistAndClose(session, save) {
    save = save || session.mustPersist === true;
    clearTimer(session.expiryTimer);
    let saved = false;
    try {
      if (session.context) {
        await session.context.close();
        session.context = null;
        session.page = null;
      }
      const info = await lstat(session.profileDir).catch(error => error?.code === "ENOENT" ? null : Promise.reject(error));
      if (info?.isDirectory() && !info.isSymbolicLink() && save) {
        await encryptProfile({
          profileDir: session.profileDir,
          vaultFile: session.vaultFile,
          ownerId: session.ownerId,
          provider: session.provider,
          accountId: session.accountId,
          env: vaultEnv
        });
        saved = true;
        session.mustPersist = false;
      }
      sessions.delete(session.sessionId);
      scopes.delete(session.scopeKey);
      clearInteractiveBrowserScopeActive(session.scopeKey);
    } catch (error) {
      if (!save) {
        sessions.delete(session.sessionId);
        scopes.delete(session.scopeKey);
        throw error;
      }
      // Keep the closed profile and its owner-bound ticket available for a
      // second save attempt. Never delete the only copy when encryption fails.
      session.mustPersist = true;
      session.expiresAt = Math.max(session.expiresAt, now() + ttlMs);
      session.expiryTimer = setTimer(() => {
        withBrowserSessionScopeLock(session.scopeKey, () => withScopeLock("session:" + session.sessionId, async () => {
          if (session.expiresAt <= now() && sessions.has(session.sessionId)) {
            await persistAndClose(session, true);
          }
        })).catch(() => {});
      }, ttlMs);
      session.expiryTimer.unref?.();
      throw error;
    } finally {
      if (!save || saved) {
        await rm(session.profileDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  async function checkpointPendingStartup(scopeKey, pending) {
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
      env: vaultEnv
    });
    await rm(pending.profileDir, { recursive: true, force: true });
    PENDING_STARTUP_CHECKPOINTS.delete(scopeKey);
    clearInteractiveBrowserScopeActive(scopeKey);
  }

  async function start({ ownerId, provider, accountId = "primary" }) {
    validateOwner(ownerId);
    const safeProvider = scopePart(provider, "provider");
    const safeAccount = scopePart(accountId, "account");
    const startUrl = START_URLS[safeProvider];
    if (!startUrl) throw new Error("interactive_browser_provider_unsupported");
    if (!sessionKeyConfigured(vaultEnv)) throw new Error("interactive_browser_vault_key_not_configured");

    const hosts = allowedHostList(vaultEnv);
    const startHost = new URL(startUrl).hostname;
    if (!hosts.includes(startHost)) throw new Error("interactive_browser_start_host_not_allowed");

    const scopeKey = [ownerId, safeProvider, safeAccount].join(":");
    return withBrowserSessionScopeLock(scopeKey, () => withScopeLock(scopeKey, async () => {
    if (isWorkerSessionCheckpointPending(scopeKey)) {
      throw new Error("interactive_browser_worker_checkpoint_pending");
    }
    const pendingStartup = PENDING_STARTUP_CHECKPOINTS.get(scopeKey);
    if (pendingStartup) {
      try { await checkpointPendingStartup(scopeKey, pendingStartup); }
      catch { throw new Error("interactive_browser_start_checkpoint_pending"); }
    }
    const activeSessionId = scopes.get(scopeKey);
    if (activeSessionId) {
      const resumed = await withScopeLock("session:" + activeSessionId, async () => {
        const activeSession = sessions.get(activeSessionId);
        if (!activeSession) {
          scopes.delete(scopeKey);
          return null;
        }
        // An earlier checkpoint may have failed after Chromium was closed.
        // Retry that save before attempting to capture or resume a closed context.
        if (activeSession.mustPersist === true || activeSession.expiresAt <= now()) {
          await persistAndClose(activeSession, true);
          return null;
        }
        const screenshot = await capture(activeSession);
        const replacementTicket = randomBytes(32).toString("base64url");
        activeSession.ticketDigest = digest(replacementTicket);
        activeSession.expiresAt = now() + ttlMs;
        clearTimer(activeSession.expiryTimer);
        activeSession.expiryTimer = setTimer(() => {
          withBrowserSessionScopeLock(scopeKey, () => withScopeLock("session:" + activeSessionId, async () => {
            if (activeSession.expiresAt <= now() && sessions.has(activeSessionId)) {
              await persistAndClose(activeSession, true);
            }
          })).catch(() => {});
        }, ttlMs);
        activeSession.expiryTimer.unref?.();
        return {
          sessionId: activeSession.sessionId, ticket: replacementTicket,
          provider: activeSession.provider, accountId: activeSession.accountId,
          expiresAt: activeSession.expiresAt, restored: false, resumed: true, screenshot
        };
      });
      if (resumed) return resumed;
    }

    const sessionId = randomUUID();
    const ticket = randomBytes(32).toString("base64url");
    const sessionRoot = await ensurePrivateDirectory(vaultEnv.SELF_HOSTED_BROWSER_SESSION_DIR || "/var/lib/ai-creative-browser/sessions");
    const ownerDir = await ensurePrivateDirectory(path.join(sessionRoot, ownerId));
    const providerDir = await ensurePrivateDirectory(path.join(ownerDir, safeProvider));
    const vaultFile = path.join(providerDir, safeAccount + ".session.enc");
    const runtimeBase = vaultEnv.SELF_HOSTED_BROWSER_RUNTIME_DIR || await lstat("/dev/shm").then(() => "/dev/shm").catch(() => os.tmpdir());
    const runtimeRoot = await ensurePrivateDirectory(path.join(runtimeBase, "ai-creative-browser-onboarding"));
    const profileDir = path.join(runtimeRoot, sessionId);
    let context;
    let restored = false;
    try {
      try {
        const info = await stat(vaultFile);
        if (now() - info.mtimeMs > vaultTtlMs) await rm(vaultFile, { force: true });
        else {
          await restoreBrowserProfile({ vaultFile, profileDir, ownerId, provider: safeProvider, accountId: safeAccount, env: vaultEnv });
          restored = true;
        }
      } catch (error) {
        if (error?.code !== "ENOENT") throw error;
      }
      if (!restored) await mkdir(profileDir, { mode: 0o700 });
      const resolverArgs = await hostResolver(hosts);
      context = await chromium.launchPersistentContext(profileDir, {
        headless: true,
        viewport: { width: 1280, height: 800 },
        acceptDownloads: false,
        serviceWorkers: "block",
        env: browserChildEnvironment(),
        args: ["--no-sandbox", "--disable-dev-shm-usage", ...resolverArgs]
      });
      await context.route("**/*", async route => {
        try {
          const url = new URL(route.request().url());
          if (url.protocol !== "https:" || (url.port && url.port !== "443") || url.username || url.password || !hosts.includes(url.hostname.toLowerCase())) return await route.abort("blockedbyclient");
          return await route.continue();
        } catch {
          return await route.abort("blockedbyclient");
        }
      });
      const page = context.pages()[0] || await context.newPage();
      page.setDefaultNavigationTimeout(15_000);
      page.setDefaultTimeout(10_000);
      page.on("dialog", dialog => dialog.dismiss().catch(() => {}));
      page.on("popup", popup => popup.close().catch(() => {}));
      await page.goto(startUrl, { waitUntil: "domcontentloaded", timeout: 15_000 });
      const finalUrl = new URL(page.url());
      if (finalUrl.protocol !== "https:" || !hosts.includes(finalUrl.hostname.toLowerCase())) {
        throw new Error("interactive_browser_final_host_not_allowed");
      }
      const session = {
        sessionId, ownerId, provider: safeProvider, accountId: safeAccount,
        ticketDigest: digest(ticket), scopeKey, profileDir, vaultFile, context, page,
        expiresAt: now() + ttlMs, expiryTimer: null
      };
      const screenshot = await capture(session);
      session.expiryTimer = setTimer(() => {
        withBrowserSessionScopeLock(scopeKey, () => withScopeLock("session:" + sessionId, async () => {
          if (session.expiresAt <= now() && sessions.has(sessionId)) await persistAndClose(session, true);
        })).catch(() => {});
      }, ttlMs);
      session.expiryTimer.unref?.();
      sessions.set(sessionId, session);
      scopes.set(scopeKey, sessionId);
      markInteractiveBrowserScopeActive(scopeKey);
      return { sessionId, ticket, provider: safeProvider, accountId: safeAccount, expiresAt: session.expiresAt, restored, screenshot };
    } catch (error) {
      let closeFailed = false;
      if (context) {
        try { await context.close(); }
        catch { closeFailed = true; }
      }
      if (closeFailed) {
        // Startup failed after Chromium opened. Preserve the private profile and
        // retry closing the live context before any encrypted checkpoint.
        PENDING_STARTUP_CHECKPOINTS.set(scopeKey, {
          profileDir, vaultFile, ownerId, provider: safeProvider,
          accountId: safeAccount, context, env: vaultEnv
        });
        markInteractiveBrowserScopeActive(scopeKey);
      } else {
        await rm(profileDir, { recursive: true, force: true }).catch(() => {});
      }
      throw error;
    }
    }));
  }

  async function screenshot(input) {
    authorize(input);
    return withScopeLock("session:" + input.sessionId, async () => {
      const session = authorize(input);
      return { screenshot: await capture(session), expiresAt: session.expiresAt };
    });
  }

  async function input({ ...inputArgs }) {
    authorize(inputArgs);
    return withScopeLock("session:" + inputArgs.sessionId, async () => {
    const session = authorize(inputArgs);
    const action = inputArgs.action;
    const page = session.page && !session.page.isClosed() ? session.page : session.context.pages()[0] || await session.context.newPage();
    session.page = page;
    if (action === "click") {
      const { x, y } = inputArgs;
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 1280 || y > 800) throw new Error("interactive_browser_click_invalid");
      await page.mouse.click(x, y);
    } else if (action === "type") {
      const value = inputArgs.text;
      if (typeof value !== "string" || value.length < 1 || value.length > 1024) throw new Error("interactive_browser_text_invalid");
      await page.keyboard.insertText(value);
    } else if (action === "key") {
      const key = inputArgs.key;
      if (typeof key !== "string" || !INPUT_KEYS.has(key)) throw new Error("interactive_browser_key_invalid");
      await page.keyboard.press(key);
    } else if (action === "scroll") {
      const { deltaX = 0, deltaY = 0 } = inputArgs;
      if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || Math.abs(deltaX) > 1000 || Math.abs(deltaY) > 1000) {
        throw new Error("interactive_browser_scroll_invalid");
      }
      await page.mouse.wheel(deltaX, deltaY);
    } else if (action === "navigate") {
      const value = inputArgs.url;
      if (typeof value !== "string" || value.length > 2048) throw new Error("interactive_browser_url_invalid");
      let url;
      try { url = new URL(value); } catch { throw new Error("interactive_browser_url_invalid"); }
      const hosts = allowedHostList(vaultEnv);
      if (url.protocol !== "https:" || (url.port && url.port !== "443") || !hosts.includes(url.hostname.toLowerCase()) || url.username || url.password) {
        throw new Error("interactive_browser_navigation_denied");
      }
      await page.goto(url.toString(), { waitUntil: "domcontentloaded" });
    } else {
      throw new Error("interactive_browser_action_unsupported");
    }
    return capture(session);
    });
  }

  async function finish(inputArgs) {
    const initial = authorize(inputArgs);
    return withBrowserSessionScopeLock(initial.scopeKey, () => withScopeLock("session:" + inputArgs.sessionId, async () => {
      const session = authorize(inputArgs);
      await persistAndClose(session, true);
      return { saved: true, provider: session.provider, accountId: session.accountId };
    }));
  }

  async function revoke({ ownerId, provider, accountId = "primary" }) {
    validateOwner(ownerId);
    const safeProvider = scopePart(provider, "provider");
    const safeAccount = scopePart(accountId, "account");
    const scopeKey = [ownerId, safeProvider, safeAccount].join(":");
    return withBrowserSessionScopeLock(scopeKey, () => withScopeLock(scopeKey, async () => {
      if (isWorkerSessionCheckpointPending(scopeKey)) {
        throw new Error("interactive_browser_worker_checkpoint_pending");
      }

      const sessionRoot = path.resolve(vaultEnv.SELF_HOSTED_BROWSER_SESSION_DIR || "/var/lib/ai-creative-browser/sessions");
      const providerDir = path.join(sessionRoot, ownerId, safeProvider);
      const vaultFile = path.join(providerDir, safeAccount + ".session.enc");
      const pending = PENDING_STARTUP_CHECKPOINTS.get(scopeKey);
      const activeSessionId = scopes.get(scopeKey);
      const removeVault = async () => {
        await ensurePrivateDirectory(providerDir);
        await rm(vaultFile, { force: true });
      };

      if (pending?.context) {
        await pending.context.close();
        pending.context = null;
      }

      const revokeActive = async () => {
        const session = activeSessionId ? sessions.get(activeSessionId) : null;
        if (session) {
          clearTimer(session.expiryTimer);
          if (session.context) {
            await session.context.close();
            session.context = null;
            session.page = null;
          }
        }
        await removeVault();
        if (pending) {
          await rm(pending.profileDir, { recursive: true, force: true });
          PENDING_STARTUP_CHECKPOINTS.delete(scopeKey);
        }
        if (session) {
          await rm(session.profileDir, { recursive: true, force: true });
          sessions.delete(session.sessionId);
        }
        scopes.delete(scopeKey);
        clearInteractiveBrowserScopeActive(scopeKey);
      };

      if (activeSessionId) {
        // Keep the per-session lock until the ticket is invalidated and its
        // profile is removed, so concurrent screenshots/input cannot touch a
        // context that has already been closed for revocation.
        await withScopeLock("session:" + activeSessionId, revokeActive);
      } else {
        await removeVault();
        if (pending) {
          await rm(pending.profileDir, { recursive: true, force: true });
          PENDING_STARTUP_CHECKPOINTS.delete(scopeKey);
        }
        clearInteractiveBrowserScopeActive(scopeKey);
      }
      return { revoked: true, provider: safeProvider, accountId: safeAccount };
    }));
  }

  async function closeAll() {
    for (const [scopeKey, pending] of [...PENDING_STARTUP_CHECKPOINTS.entries()]) {
      await withBrowserSessionScopeLock(scopeKey, () => withScopeLock(scopeKey, async () => {
        const current = PENDING_STARTUP_CHECKPOINTS.get(scopeKey);
        if (current) await checkpointPendingStartup(scopeKey, current);
      }));
    }
    const active = [...sessions.values()];
    const results = await Promise.allSettled(active.map(session =>
      withBrowserSessionScopeLock(session.scopeKey, () => withScopeLock("session:" + session.sessionId, async () => {
        if (sessions.has(session.sessionId)) await persistAndClose(session, true);
      }))
    ));
    if (results.some(result => result.status === "rejected")) throw new Error("interactive_browser_shutdown_checkpoint_failed");
    return { closed: active.length };
  }

  return {
    start,
    screenshot,
    input,
    finish,
    revoke,
    closeAll,
    get activeCount() { return sessions.size; }
  };
}
