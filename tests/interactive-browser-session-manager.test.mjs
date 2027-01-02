import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createInteractiveBrowserSessionManager } from "../browser-agent/interactive-browser-session-manager.mjs";
import { encryptBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";

const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
const otherOwner = "39ff2a4a-5852-4a95-8313-984014098dd9";
const key = Buffer.alloc(32, 29).toString("base64");

function fakeChromium() {
  return {
    async launchPersistentContext(profileDir) {
      await mkdir(profileDir, { recursive: true });
      const page = {
        currentUrl: "about:blank",
        closed: false,
        mouse: {
          async click(x, y) { page.lastClick = [x, y]; },
          async wheel(x, y) { page.lastScroll = [x, y]; }
        },
        keyboard: {
          async insertText(value) { page.lastTyped = value; },
          async press(value) { page.lastKey = value; }
        },
        setDefaultNavigationTimeout() {},
        setDefaultTimeout() {},
        isClosed() { return page.closed; },
        on() {},
        async goto(url) {
          page.currentUrl = url;
          const cookiePath = path.join(profileDir, "Cookies");
          try { await stat(cookiePath); }
          catch { await (await import("node:fs/promises")).writeFile(cookiePath, "synthetic-authenticated-cookie"); }
        },
        url() { return page.currentUrl; },
        async screenshot() { return Buffer.alloc(256, 7); }
      };
      return {
        route: async () => {},
        pages: () => [page],
        async newPage() { return page; },
        async close() { page.closed = true; }
      };
    }
  };
}

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "interactive-browser-session-"));
  const env = {
    CLOUD_BROWSER_SESSION_KEY: key,
    SELF_HOSTED_BROWSER_ALLOWED_HOSTS: "www.instagram.com,instagram.com",
    SELF_HOSTED_BROWSER_SESSION_DIR: path.join(root, "vault"),
    SELF_HOSTED_BROWSER_RUNTIME_DIR: path.join(root, "runtime"),
    SELF_HOSTED_BROWSER_ONBOARDING_TTL_MS: "60000"
  };
  const manager = createInteractiveBrowserSessionManager({
    env,
    chromium: fakeChromium(),
    hostResolver: async () => []
  });
  return { root, env, manager };
}

test("interactive onboarding is owner-bound and returns only a bounded screenshot", async () => {
  const { root, manager } = await setup();
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "main" });
    assert.equal(started.provider, "instagram");
    assert.equal(started.accountId, "main");
    assert.equal(started.restored, false);
    assert.match(started.sessionId, /^[0-9a-f-]{36}$/i);
    assert.match(started.ticket, /^[A-Za-z0-9_-]{40,64}$/);
    assert.equal(started.screenshot.mimeType, "image/jpeg");
    assert.equal(Buffer.from(started.screenshot.imageBase64, "base64").length, 256);
    assert.equal(manager.activeCount, 1);
    const snapshot = await manager.screenshot({ ownerId, sessionId: started.sessionId, ticket: started.ticket });
    assert.equal(snapshot.screenshot.mimeType, "image/jpeg");
    assert.equal(snapshot.expiresAt, started.expiresAt);
    await assert.rejects(
      () => manager.screenshot({ ownerId: otherOwner, sessionId: started.sessionId, ticket: started.ticket }),
      /session_unauthorized/
    );
    await assert.rejects(
      () => manager.screenshot({ ownerId, sessionId: started.sessionId, ticket: "A".repeat(43) }),
      /session_unauthorized/
    );
    const resumed = await manager.start({ ownerId, provider: "instagram", accountId: "main" });
    assert.equal(resumed.sessionId, started.sessionId);
    assert.equal(resumed.restored, false);
    assert.equal(resumed.resumed, true);
    assert.notEqual(resumed.ticket, started.ticket);
    await assert.rejects(
      () => manager.screenshot({ ownerId, sessionId: started.sessionId, ticket: started.ticket }),
      /session_unauthorized/
    );
    await manager.finish({ ownerId, sessionId: resumed.sessionId, ticket: resumed.ticket });
    assert.equal(manager.activeCount, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("interactive controls accept only bounded human input and allowlisted navigation", async () => {
  const { root, manager } = await setup();
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "main" });
    const auth = { ownerId, sessionId: started.sessionId, ticket: started.ticket };
    assert.equal((await manager.input({ ...auth, action: "click", x: 40, y: 80 })).mimeType, "image/jpeg");
    assert.equal((await manager.input({ ...auth, action: "type", text: "manual-input" })).mimeType, "image/jpeg");
    assert.equal((await manager.input({ ...auth, action: "key", key: "Enter" })).mimeType, "image/jpeg");
    assert.equal((await manager.input({ ...auth, action: "scroll", deltaY: 300 })).mimeType, "image/jpeg");
    assert.equal((await manager.input({ ...auth, action: "navigate", url: "https://instagram.com/" })).mimeType, "image/jpeg");
    await assert.rejects(() => manager.input({ ...auth, action: "click", x: 5000, y: 10 }), /click_invalid/);
    await assert.rejects(() => manager.input({ ...auth, action: "type", text: "x".repeat(1025) }), /text_invalid/);
    await assert.rejects(() => manager.input({ ...auth, action: "key", key: "Control+V" }), /key_invalid/);
    await assert.rejects(() => manager.input({ ...auth, action: "navigate", url: "https://evil.example/" }), /navigation_denied/);
    await assert.rejects(() => manager.input({ ...auth, action: "navigate", url: "https://instagram.com:8443/" }), /navigation_denied/);
    await assert.rejects(() => manager.input({ ...auth, action: "navigate", url: "https://user@instagram.com/" }), /navigation_denied/);
    await assert.rejects(() => manager.input({ ...auth, action: "navigate", url: "https://instagram.com:444/" }), /navigation_denied/);
    await assert.rejects(() => manager.input({ ...auth, action: "evaluate", script: "document.cookie" }), /action_unsupported/);
    await manager.finish(auth);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("finishing an onboarding session encrypts the profile and a new manager restores it", async () => {
  const { root, env, manager } = await setup();
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "main" });
    const auth = { ownerId, sessionId: started.sessionId, ticket: started.ticket };
    await manager.finish(auth);
    const vaultFile = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "main.session.enc");
    const encrypted = await readFile(vaultFile);
    assert.ok(encrypted.length > 64);
    assert.equal(encrypted.includes(Buffer.from("synthetic-authenticated-cookie")), false);
    const restoredManager = createInteractiveBrowserSessionManager({
      env,
      chromium: fakeChromium(),
      hostResolver: async () => []
    });
    const restored = await restoredManager.start({ ownerId, provider: "instagram", accountId: "main" });
    assert.equal(restored.restored, true);
    await restoredManager.finish({ ownerId, sessionId: restored.sessionId, ticket: restored.ticket });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("interactive onboarding fails closed without a session key or required start host", async () => {
  const { root, env } = await setup();
  try {
    const noKey = createInteractiveBrowserSessionManager({
      env: { ...env, CLOUD_BROWSER_SESSION_KEY: "" },
      chromium: fakeChromium(),
      hostResolver: async () => []
    });
    await assert.rejects(() => noKey.start({ ownerId, provider: "instagram", accountId: "main" }), /vault_key_not_configured/);
    const noHost = createInteractiveBrowserSessionManager({
      env: { ...env, SELF_HOSTED_BROWSER_ALLOWED_HOSTS: "instagram.com" },
      chromium: fakeChromium(),
      hostResolver: async () => []
    });
    await assert.rejects(() => noHost.start({ ownerId, provider: "instagram", accountId: "main" }), /start_host_not_allowed/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("concurrent starts cannot create two interactive sessions for the same account", async () => {
  const { root, env } = await setup();
  try {
    const chromium = fakeChromium();
    const launch = chromium.launchPersistentContext;
    chromium.launchPersistentContext = async (...args) => {
      await new Promise(resolve => setTimeout(resolve, 25));
      return launch(...args);
    };
    const manager = createInteractiveBrowserSessionManager({ env, chromium, hostResolver: async () => [] });
    const results = await Promise.allSettled([
      manager.start({ ownerId, provider: "instagram", accountId: "main" }),
      manager.start({ ownerId, provider: "instagram", accountId: "main" })
    ]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 2);
    const [first, second] = results.map(result => result.value);
    assert.equal(first.sessionId, second.sessionId);
    assert.notEqual(first.ticket, second.ticket);
    await assert.rejects(
      () => manager.screenshot({ ownerId, sessionId: first.sessionId, ticket: first.ticket }),
      /session_unauthorized/
    );
    await manager.finish({ ownerId, sessionId: second.sessionId, ticket: second.ticket });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("graceful relay shutdown checkpoints an active interactive session for restart recovery", async () => {
  const { root, env, manager } = await setup();
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "shutdown" });
    assert.equal(manager.activeCount, 1);
    const result = await manager.closeAll();
    assert.deepEqual(result, { closed: 1 });
    assert.equal(manager.activeCount, 0);
    const vaultFile = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "shutdown.session.enc");
    const encrypted = await readFile(vaultFile);
    assert.ok(encrypted.length > 64);
    assert.equal(encrypted.includes(Buffer.from("synthetic-authenticated-cookie")), false);
    const restoredManager = createInteractiveBrowserSessionManager({
      env,
      chromium: fakeChromium(),
      hostResolver: async () => []
    });
    const restored = await restoredManager.start({ ownerId, provider: "instagram", accountId: "shutdown" });
    assert.equal(restored.restored, true);
    await restoredManager.finish({ ownerId, sessionId: restored.sessionId, ticket: restored.ticket });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("graceful Relay shutdown checkpoints active browser profiles for recovery", async () => {
  const { root, env, manager } = await setup();
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "main" });
    assert.equal(manager.activeCount, 1);
    assert.deepEqual(await manager.closeAll(), { closed: 1 });
    assert.equal(manager.activeCount, 0);
    const restoredManager = createInteractiveBrowserSessionManager({
      env, chromium: fakeChromium(), hostResolver: async () => []
    });
    const restored = await restoredManager.start({ ownerId, provider: "instagram", accountId: "main" });
    assert.equal(restored.restored, true);
    await restoredManager.finish({ ownerId, sessionId: restored.sessionId, ticket: restored.ticket });
    await assert.rejects(
      () => manager.screenshot({ ownerId, sessionId: started.sessionId, ticket: started.ticket }),
      /session_unauthorized/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("failed session encryption preserves the profile for a successful retry", async () => {
  const { root, env } = await setup();
  let attempts = 0;
  const manager = createInteractiveBrowserSessionManager({
    env,
    chromium: fakeChromium(),
    hostResolver: async () => [],
    encryptProfile: async options => {
      attempts += 1;
      if (attempts === 1) throw new Error("synthetic_vault_write_failure");
      return encryptBrowserProfile(options);
    }
  });
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "retry" });
    const auth = { ownerId, sessionId: started.sessionId, ticket: started.ticket };
    const profileDir = path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-onboarding", started.sessionId);
    await assert.rejects(() => manager.finish(auth), /synthetic_vault_write_failure/);
    assert.equal(manager.activeCount, 1);
    assert.equal((await stat(path.join(profileDir, "Cookies"))).isFile(), true);
    await manager.closeAll();
    assert.equal(manager.activeCount, 0);
    assert.equal(attempts, 2);
    const vaultFile = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "retry.session.enc");
    const encrypted = await readFile(vaultFile);
    assert.ok(encrypted.length > 64);
    assert.equal(encrypted.includes(Buffer.from("synthetic-authenticated-cookie")), false);
    await assert.rejects(() => stat(profileDir), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("failed Chromium close keeps the profile intact until a later encrypted checkpoint", async () => {
  const { root, env } = await setup();
  let closeAttempts = 0;
  const chromium = fakeChromium();
  const launch = chromium.launchPersistentContext;
  chromium.launchPersistentContext = async (...args) => {
    const context = await launch(...args);
    const close = context.close;
    context.close = async () => {
      closeAttempts += 1;
      if (closeAttempts === 1) throw new Error("synthetic_browser_close_failure");
      return close();
    };
    return context;
  };
  const manager = createInteractiveBrowserSessionManager({
    env, chromium, hostResolver: async () => []
  });
  try {
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "close-retry" });
    const profileDir = path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-onboarding", started.sessionId);
    await assert.rejects(
      () => manager.finish({ ownerId, sessionId: started.sessionId, ticket: started.ticket }),
      /synthetic_browser_close_failure/
    );
    assert.equal(manager.activeCount, 1);
    assert.equal((await stat(path.join(profileDir, "Cookies"))).isFile(), true);
    await manager.closeAll();
    assert.equal(manager.activeCount, 0);
    assert.equal(closeAttempts, 2);
    const vaultFile = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "close-retry.session.enc");
    assert.ok((await stat(vaultFile)).isFile());
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("failed startup close preserves the profile until a later encrypted checkpoint", async () => {
  const { root, env } = await setup();
  let closeAttempts = 0;
  const chromium = fakeChromium();
  const launch = chromium.launchPersistentContext;
  chromium.launchPersistentContext = async (...args) => {
    const context = await launch(...args);
    const page = context.pages()[0];
    const goto = page.goto;
    page.goto = async () => { throw new Error("synthetic_navigation_failure"); };
    const close = context.close;
    context.close = async () => {
      closeAttempts += 1;
      if (closeAttempts === 1) throw new Error("synthetic_startup_close_failure");
      return close();
    };
    return context;
  };
  const manager = createInteractiveBrowserSessionManager({ env, chromium, hostResolver: async () => [] });
  try {
    await assert.rejects(
      () => manager.start({ ownerId, provider: "instagram", accountId: "startup-close" }),
      /synthetic_navigation_failure/
    );
    const runtimeRoot = path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-onboarding");
    const entries = await (await import("node:fs/promises")).readdir(runtimeRoot);
    assert.equal(entries.length, 1);
    const profileDir = path.join(runtimeRoot, entries[0]);
    assert.equal((await stat(profileDir)).isDirectory(), true);
    await manager.closeAll();
    assert.equal(closeAttempts, 2);
    const vaultFile = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "startup-close.session.enc");
    const encrypted = await readFile(vaultFile);
    assert.ok(encrypted.length > 64);
    assert.equal(encrypted.includes(Buffer.from("synthetic-authenticated-cookie")), false);
    await assert.rejects(() => stat(profileDir), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("owner can revoke an active or persisted account session and force fresh authentication", async () => {
  const { root, env } = await setup();
  try {
    const manager = createInteractiveBrowserSessionManager({
      env, chromium: fakeChromium(), hostResolver: async () => []
    });
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "revoke-me" });
    await manager.finish({ ownerId, sessionId: started.sessionId, ticket: started.ticket });
    const vaultFile = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "revoke-me.session.enc");
    assert.equal((await stat(vaultFile)).isFile(), true);

    const restored = await manager.start({ ownerId, provider: "instagram", accountId: "revoke-me" });
    assert.equal(restored.restored, true);
    const result = await manager.revoke({ ownerId, provider: "instagram", accountId: "revoke-me" });
    assert.deepEqual(result, { revoked: true, provider: "instagram", accountId: "revoke-me" });
    assert.equal(manager.activeCount, 0);
    await assert.rejects(stat(vaultFile), { code: "ENOENT" });

    const freshManager = createInteractiveBrowserSessionManager({
      env, chromium: fakeChromium(), hostResolver: async () => []
    });
    const fresh = await freshManager.start({ ownerId, provider: "instagram", accountId: "revoke-me" });
    assert.equal(fresh.restored, false);
    await freshManager.finish({ ownerId, sessionId: fresh.sessionId, ticket: fresh.ticket });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
