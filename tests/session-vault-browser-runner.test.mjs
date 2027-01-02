import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm, readdir, utimes, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createVaultBackedBrowserRunner, revokeBrowserSession, createPinnedHostResolverArgs } from "../browser-agent/session-vault-browser-runner.mjs";
import { createInteractiveBrowserSessionManager } from "../browser-agent/interactive-browser-session-manager.mjs";
import { encryptBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";
import { isAllowedBrowserUrl } from "../browser-agent/browser-url-policy.mjs";
import { readFileSync } from "node:fs";

const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
const key = Buffer.alloc(32, 19).toString("base64");

function fakeChromium() {
  return {
    async launchPersistentContext(profileDir) {
      return {
        route: async () => {},
        pages: () => [{
          setDefaultNavigationTimeout() {},
          setDefaultTimeout() {},
          on() {},
          async goto() {
            const cookiePath = path.join(profileDir, "Cookies");
            try { await stat(cookiePath); }
            catch { await writeFile(cookiePath, "session-cookie-survives-restart"); }
          },
          url: () => "https://example.com/account",
          locator: () => ({ innerText: async () => {
            try { return await readFile(path.join(profileDir, "Cookies"), "utf8"); }
            catch { return "fresh-session"; }
          } }),
          title: async () => "Example Account"
        }],
        async newPage() { throw new Error("unexpected_new_page"); },
        async close() {}
      };
    },
    async launch() { throw new Error("ephemeral_runner_not_expected"); }
  };
}

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "relay-session-vault-"));
  const env = {
    SELF_HOSTED_BROWSER_SESSION_DIR: path.join(root, "vault"),
    SELF_HOSTED_BROWSER_RUNTIME_DIR: path.join(root, "runtime"),
    SELF_HOSTED_BROWSER_SESSION_TTL_MS: String(30 * 24 * 60 * 60 * 1000),
    CLOUD_BROWSER_SESSION_KEY: key
  };
  return { root, env };
}

test("standalone Relay pins allowlisted DNS hosts to validated public IPs before Chromium launch", () => {
  const relaySource = readFileSync(new URL("../browser-agent/self-hosted-relay-server.mjs", import.meta.url), "utf8");
  assert.match(relaySource, /createVaultBackedBrowserRunner, createPinnedHostResolverArgs/);
  assert.match(relaySource, /const resolverArgs = await createPinnedHostResolverArgs\(allowedHosts\)/);
  assert.match(relaySource, /args: \["--no-sandbox", "--disable-dev-shm-usage", \.\.\.resolverArgs\]/);
});

test("browser URL policy allows only allowlisted HTTPS origins on the default port without embedded credentials", () => {
  const allowed = ["example.com"];
  assert.equal(isAllowedBrowserUrl("https://example.com/path", allowed), true);
  assert.equal(isAllowedBrowserUrl("https://example.com:443/path", allowed), true);
  assert.equal(isAllowedBrowserUrl("http://example.com/path", allowed), false);
  assert.equal(isAllowedBrowserUrl("https://example.com:8443/path", allowed), false);
  assert.equal(isAllowedBrowserUrl("https://user:pass@example.com/path", allowed), false);
  assert.equal(isAllowedBrowserUrl("https://evil.example/path", allowed), false);
  assert.equal(isAllowedBrowserUrl("not a URL", allowed), false);
});

test("relay persists an encrypted owner/account-scoped browser session and restores it on next run", async () => {
  const { root, env } = await setup();
  try {
    const run = createVaultBackedBrowserRunner({ env, chromium: fakeChromium() });
    const command = { ownerId, url: "https://example.com/account", browserProfileUseApproved: true, sessionProvider: "chrome", sessionAccountId: "primary" };
    const first = await run(command, ["example.com"]);
    assert.equal(first.sessionPersisted, true);
    assert.equal(first.sessionRestored, false);
    const vault = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "chrome", "primary.session.enc");
    const encrypted = await readFile(vault);
    assert.equal(encrypted.includes(Buffer.from("session-cookie-survives-restart")), false);
    const second = await run(command, ["example.com"]);
    assert.equal(second.sessionRestored, true);
    assert.equal(second.content, "session-cookie-survives-restart");
    assert.deepEqual(await readdir(path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-runtime")), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("relay separates browser sessions by owner and account scope", async () => {
  const { root, env } = await setup();
  try {
    const run = createVaultBackedBrowserRunner({ env, chromium: fakeChromium() });
    await run({ ownerId, url: "https://example.com", browserProfileUseApproved: true, sessionAccountId: "social-a" }, ["example.com"]);
    await run({ ownerId, url: "https://example.com", browserProfileUseApproved: true, sessionAccountId: "social-b" }, ["example.com"]);
    await run({ ownerId: "49ff2a4a-5852-4a95-8313-984014098dd6", url: "https://example.com", browserProfileUseApproved: true, sessionAccountId: "social-a" }, ["example.com"]);
    const rootEntries = await readdir(path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "chrome"));
    assert.deepEqual(rootEntries.sort(), ["social-a.session.enc", "social-b.session.enc"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("expired browser sessions are discarded and require an explicit re-authentication handoff", async () => {
  const { root, env } = await setup();
  try {
    env.SELF_HOSTED_BROWSER_SESSION_TTL_MS = String(60_000);
    const run = createVaultBackedBrowserRunner({ env, chromium: fakeChromium(), now: () => Date.now() });
    const command = { ownerId, url: "https://example.com", browserProfileUseApproved: true };
    await run(command, ["example.com"]);
    const vault = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "chrome", "primary.session.enc");
    const old = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(vault, old, old);
    await assert.rejects(
      run(command, ["example.com"]),
      /browser_session_expired_reauthentication_required/
    );
    await assert.rejects(stat(vault), { code: "ENOENT" });
    assert.deepEqual(await readdir(path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-runtime")), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("concurrent requests for the same owner/provider/account serialize profile restore and checkpoint", async () => {
  const { root, env } = await setup();
  let active = 0;
  let maximumActive = 0;
  try {
    const base = fakeChromium();
    const chromium = {
      async launchPersistentContext(profileDir, options) {
        active += 1;
        maximumActive = Math.max(maximumActive, active);
        const context = await base.launchPersistentContext(profileDir, options);
        return {
          ...context,
          async close() {
            await new Promise(resolve => setTimeout(resolve, 15));
            await context.close();
            active -= 1;
          }
        };
      }
    };
    const run = createVaultBackedBrowserRunner({ env, chromium });
    const command = { ownerId, url: "https://example.com/account", browserProfileUseApproved: true, sessionProvider: "chrome", sessionAccountId: "primary" };
    const results = await Promise.all([run(command, ["example.com"]), run(command, ["example.com"])]);
    assert.equal(results.length, 2);
    assert.equal(maximumActive, 1);
    assert.equal(results[0].sessionRestored, false);
    assert.equal(results[1].sessionRestored, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session revocation deletes only the selected owner/provider/account vault", async () => {
  const { root, env } = await setup();
  try {
    const run = createVaultBackedBrowserRunner({ env, chromium: fakeChromium() });
    await run({ ownerId, url: "https://example.com", browserProfileUseApproved: true, sessionAccountId: "social-a" }, ["example.com"]);
    await run({ ownerId, url: "https://example.com", browserProfileUseApproved: true, sessionAccountId: "social-b" }, ["example.com"]);
    const result = await revokeBrowserSession({ sessionRoot: env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, provider: "chrome", accountId: "social-a" });
    assert.equal(result.revoked, true);
    const remaining = await readdir(path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "chrome"));
    assert.deepEqual(remaining, ["social-b.session.enc"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("revocation tombstones a pending profile so a later close retry cannot resurrect it", async () => {
  const { root, env } = await setup();
  let closeAttempts = 0;
  try {
    const base = fakeChromium();
    const chromium = {
      async launchPersistentContext(profileDir, options) {
        const context = await base.launchPersistentContext(profileDir, options);
        return {
          ...context,
          async close() {
            closeAttempts += 1;
            if (closeAttempts <= 2) throw new Error("synthetic_context_close_failure");
            await context.close();
          }
        };
      }
    };
    const run = createVaultBackedBrowserRunner({ env, chromium });
    const command = { ownerId, url: "https://example.com", browserProfileUseApproved: true, sessionProvider: "chrome", sessionAccountId: "social-a" };
    await assert.rejects(run(command, ["example.com"]), /browser_session_checkpoint_failed/);
    const vault = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "chrome", "social-a.session.enc");
    const revoked = await revokeBrowserSession({ sessionRoot: env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, provider: "chrome", accountId: "social-a" });
    assert.deepEqual(revoked, { revoked: true, cleanupPending: true });
    assert.equal(await stat(vault).then(() => true).catch(() => false), false);
    await run.flushPendingCheckpoints();
    assert.equal(closeAttempts, 3);
    assert.equal(await stat(vault).then(() => true).catch(() => false), false);
    assert.deepEqual(await readdir(path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-runtime")), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("session persistence is disabled unless explicit profile-use approval is present", async () => {
  const { root, env } = await setup();
  try {
    const chromium = {
      async launch() {
        return {
          async newContext() {
            return {
              async route() {},
              async newPage() {
                return {
                  setDefaultNavigationTimeout() {}, setDefaultTimeout() {}, on() {},
                  async goto() {}, url: () => "https://example.com",
                  locator: () => ({ innerText: async () => "public content" }),
                  title: async () => "Example"
                };
              },
              async close() {}
            };
          },
          async close() {}
        };
      }
    };
    const run = createVaultBackedBrowserRunner({ env, chromium });
    const result = await run({ ownerId, url: "https://example.com", browserProfileUseApproved: false }, ["example.com"]);
    assert.equal(result.sessionPersisted, false);
    assert.equal(await readdir(env.SELF_HOSTED_BROWSER_SESSION_DIR).then(() => true).catch(() => false), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("relay captures encryption keys privately and strips them from browser child environment", async () => {
  const { root, env } = await setup();
  const names = ["CLOUD_BROWSER_SESSION_KEY", "SELF_HOSTED_BROWSER_SESSION_DIR", "SELF_HOSTED_BROWSER_RUNTIME_DIR", "SELF_HOSTED_BROWSER_SESSION_TTL_MS"];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.CLOUD_BROWSER_SESSION_KEY = key;
    process.env.SELF_HOSTED_BROWSER_SESSION_DIR = env.SELF_HOSTED_BROWSER_SESSION_DIR;
    process.env.SELF_HOSTED_BROWSER_RUNTIME_DIR = env.SELF_HOSTED_BROWSER_RUNTIME_DIR;
    process.env.SELF_HOSTED_BROWSER_SESSION_TTL_MS = env.SELF_HOSTED_BROWSER_SESSION_TTL_MS;
    let childSawKey = "not_checked";
    let childEnvironment;
    const base = fakeChromium();
    const chromium = {
      async launchPersistentContext(profileDir, options) {
        childSawKey = process.env.CLOUD_BROWSER_SESSION_KEY;
        childEnvironment = options.env;
        return base.launchPersistentContext(profileDir, options);
      }
    };
    const run = createVaultBackedBrowserRunner({ env: process.env, chromium });
    assert.equal(process.env.CLOUD_BROWSER_SESSION_KEY, undefined);
    await run({ ownerId, url: "https://example.com", browserProfileUseApproved: true }, ["example.com"]);
    assert.equal(childSawKey, undefined);
    assert.equal(childEnvironment.CLOUD_BROWSER_SESSION_KEY, undefined);
    assert.equal(Object.keys(childEnvironment).some(name => /SECRET|TOKEN|KEY/.test(name)), false);
    const vault = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "chrome", "primary.session.enc");
    assert.equal((await stat(vault)).isFile(), true);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
    await rm(root, { recursive: true, force: true });
  }
});


test("browser DNS resolution is pinned to validated public addresses", async () => {
  const args = await createPinnedHostResolverArgs(["example.com", "cdn.example.com"], async hostname => {
    if (hostname === "example.com") return [{ address: "93.184.216.34", family: 4 }];
    return [{ address: "2606:4700:4700::1111", family: 6 }];
  });
  assert.deepEqual(args, ["--host-resolver-rules=MAP example.com 93.184.216.34,MAP cdn.example.com [2606:4700:4700::1111]"]);
  await assert.rejects(
    () => createPinnedHostResolverArgs(["example.com"], async () => [{ address: "127.0.0.1", family: 4 }]),
    /browser_target_host_not_public/
  );
  await assert.rejects(
    () => createPinnedHostResolverArgs(["example.com"], async () => [{ address: "2001:db8::1", family: 6 }]),
    /browser_target_host_not_public/
  );
});


test("relay loads the session encryption key from a mounted secret file", async () => {
  const { root, env } = await setup();
  try {
    delete env.CLOUD_BROWSER_SESSION_KEY;
    const keyFile = path.join(root, "session-key");
    await writeFile(keyFile, key + "\n", { mode: 0o440 });
    env.CLOUD_BROWSER_SESSION_KEY_FILE = keyFile;
    const run = createVaultBackedBrowserRunner({ env, chromium: fakeChromium() });
    const command = { ownerId, url: "https://example.com/account", browserProfileUseApproved: true };
    assert.equal((await run(command, ["example.com"])).sessionPersisted, true);
    assert.equal((await run(command, ["example.com"])).sessionRestored, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


function sharedInteractiveAndWorkerChromium() {
  return {
    async launchPersistentContext(profileDir) {
      await mkdir(profileDir, { recursive: true });
      const cookiePath = path.join(profileDir, "Cookies");
      const page = {
        currentUrl: "about:blank",
        closed: false,
        mouse: {
          async click() {},
          async wheel() {}
        },
        keyboard: {
          async insertText() {},
          async press() {}
        },
        setDefaultNavigationTimeout() {},
        setDefaultTimeout() {},
        isClosed() { return page.closed; },
        on() {},
        async goto(url) {
          page.currentUrl = url;
          try { await stat(cookiePath); }
          catch { await writeFile(cookiePath, "synthetic-instagram-session-cookie"); }
        },
        url() { return page.currentUrl; },
        async screenshot() { return Buffer.alloc(256, 8); },
        locator() {
          return {
            async innerText() {
              try { return await readFile(cookiePath, "utf8"); }
              catch { return "fresh-session"; }
            }
          };
        },
        async title() { return "Instagram"; }
      };
      return {
        async route() {},
        pages: () => [page],
        async newPage() { return page; },
        async close() { page.closed = true; }
      };
    },
    async launch() {
      throw new Error("ephemeral_runner_not_expected");
    }
  };
}

test("Worker reuses the encrypted Instagram session created by manual browser onboarding", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-onboarding-worker-reuse-"));
  const env = {
    CLOUD_BROWSER_SESSION_KEY: key,
    SELF_HOSTED_BROWSER_ALLOWED_HOSTS: "www.instagram.com,instagram.com",
    SELF_HOSTED_BROWSER_SESSION_DIR: path.join(root, "vault"),
    SELF_HOSTED_BROWSER_RUNTIME_DIR: path.join(root, "runtime"),
    SELF_HOSTED_BROWSER_ONBOARDING_TTL_MS: "60000",
    SELF_HOSTED_BROWSER_SESSION_TTL_MS: String(30 * 24 * 60 * 60 * 1000)
  };
  try {
    const onboarding = createInteractiveBrowserSessionManager({
      env,
      chromium: sharedInteractiveAndWorkerChromium(),
      hostResolver: async () => []
    });
    const started = await onboarding.start({ ownerId, provider: "instagram", accountId: "primary" });
    const workerWhileOnboarding = createVaultBackedBrowserRunner({
      env,
      chromium: sharedInteractiveAndWorkerChromium()
    });
    await assert.rejects(
      () => workerWhileOnboarding({
        ownerId,
        url: "https://93.184.216.34/account",
        browserProfileUseApproved: true,
        sessionProvider: "instagram",
        sessionAccountId: "primary"
      }, ["93.184.216.34"]),
      /browser_session_interactive_in_progress/
    );
    await onboarding.finish({ ownerId, sessionId: started.sessionId, ticket: started.ticket });

    const vault = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "primary.session.enc");
    const encrypted = await readFile(vault);
    assert.equal(encrypted.includes(Buffer.from("synthetic-instagram-session-cookie")), false);

    // Simulate a Relay process restart: a fresh manager must restore the encrypted profile.
    const restartedRelayManager = createInteractiveBrowserSessionManager({
      env,
      chromium: sharedInteractiveAndWorkerChromium(),
      hostResolver: async () => []
    });
    const restarted = await restartedRelayManager.start({ ownerId, provider: "instagram", accountId: "primary" });
    assert.equal(restarted.restored, true);
    await restartedRelayManager.closeAll();

    const worker = createVaultBackedBrowserRunner({
      env,
      chromium: sharedInteractiveAndWorkerChromium()
    });
    const result = await worker({
      ownerId,
      url: "https://93.184.216.34/account",
      browserProfileUseApproved: true,
      sessionProvider: "instagram",
      sessionAccountId: "primary"
    }, ["93.184.216.34"]);

    assert.equal(result.sessionRestored, true);
    assert.equal(result.content, "synthetic-instagram-session-cookie");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("onboarding TTL expiry checkpoints the encrypted profile for a later Relay restart", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-onboarding-ttl-checkpoint-"));
  const env = {
    CLOUD_BROWSER_SESSION_KEY: key,
    SELF_HOSTED_BROWSER_ALLOWED_HOSTS: "www.instagram.com,instagram.com",
    SELF_HOSTED_BROWSER_SESSION_DIR: path.join(root, "vault"),
    SELF_HOSTED_BROWSER_RUNTIME_DIR: path.join(root, "runtime"),
    SELF_HOSTED_BROWSER_ONBOARDING_TTL_MS: "60000",
    SELF_HOSTED_BROWSER_SESSION_TTL_MS: String(30 * 24 * 60 * 60 * 1000)
  };
  const timers = [];
  let currentTime = Date.now();
  try {
    const manager = createInteractiveBrowserSessionManager({
      env,
      now: () => currentTime,
      chromium: sharedInteractiveAndWorkerChromium(),
      hostResolver: async () => [],
      setTimer(callback) {
        const timer = { callback, unref() {} };
        timers.push(timer);
        return timer;
      },
      clearTimer(timer) { if (timer) timer.cleared = true; }
    });
    const started = await manager.start({ ownerId, provider: "instagram", accountId: "primary" });
    const expiry = timers.find(timer => !timer.cleared);
    assert.ok(expiry, "onboarding expiry timer should be registered");
    currentTime += 60_001;
    expiry.callback();
    for (let attempt = 0; attempt < 50 && manager.activeCount !== 0; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }

    assert.equal(manager.activeCount, 0);
    const vault = path.join(env.SELF_HOSTED_BROWSER_SESSION_DIR, ownerId, "instagram", "primary.session.enc");
    const encrypted = await readFile(vault);
    assert.equal(encrypted.includes(Buffer.from("synthetic-instagram-session-cookie")), false);

    const restarted = createInteractiveBrowserSessionManager({
      env,
      chromium: sharedInteractiveAndWorkerChromium(),
      hostResolver: async () => []
    });
    const restored = await restarted.start({ ownerId, provider: "instagram", accountId: "primary" });
    assert.equal(restored.restored, true);
    await restarted.closeAll();
    assert.ok(started.sessionId);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("a failed onboarding expiry checkpoint is retried before a closed session can resume", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-onboarding-checkpoint-retry-"));
  const env = {
    CLOUD_BROWSER_SESSION_KEY: key,
    SELF_HOSTED_BROWSER_ALLOWED_HOSTS: "www.instagram.com,instagram.com",
    SELF_HOSTED_BROWSER_SESSION_DIR: path.join(root, "vault"),
    SELF_HOSTED_BROWSER_RUNTIME_DIR: path.join(root, "runtime"),
    SELF_HOSTED_BROWSER_ONBOARDING_TTL_MS: "60000",
    SELF_HOSTED_BROWSER_SESSION_TTL_MS: String(30 * 24 * 60 * 60 * 1000)
  };
  const timers = [];
  let currentTime = Date.now();
  let encryptAttempts = 0;
  try {
    const manager = createInteractiveBrowserSessionManager({
      env,
      now: () => currentTime,
      chromium: sharedInteractiveAndWorkerChromium(),
      hostResolver: async () => [],
      encryptProfile: async input => {
        encryptAttempts += 1;
        if (encryptAttempts === 1) throw new Error("synthetic_checkpoint_write_failure");
        return encryptBrowserProfile(input);
      },
      setTimer(callback) {
        const timer = { callback, unref() {} };
        timers.push(timer);
        return timer;
      },
      clearTimer(timer) { if (timer) timer.cleared = true; }
    });
    await manager.start({ ownerId, provider: "instagram", accountId: "primary" });
    const expiry = timers.find(timer => !timer.cleared);
    assert.ok(expiry);
    currentTime += 60_001;
    expiry.callback();

    for (let attempt = 0; attempt < 50 && timers.length < 2; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(manager.activeCount, 1, "failed checkpoint must retain its retry state");
    assert.equal(encryptAttempts, 1);

    const resumed = await manager.start({ ownerId, provider: "instagram", accountId: "primary" });
    assert.equal(resumed.restored, true, "retry must checkpoint then restore the encrypted profile");
    assert.equal(encryptAttempts, 2);
    await manager.closeAll();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("failed Worker profile encryption preserves the private runtime profile and retries before restore", async () => {
  const { root, env } = await setup();
  let encryptAttempts = 0;
  try {
    const run = createVaultBackedBrowserRunner({
      env,
      chromium: fakeChromium(),
      encryptProfile: async input => {
        encryptAttempts += 1;
        if (encryptAttempts === 1) throw new Error("synthetic_vault_write_failure");
        return encryptBrowserProfile(input);
      }
    });
    const command = {
      ownerId,
      url: "https://example.com/account",
      browserProfileUseApproved: true,
      sessionProvider: "chrome",
      sessionAccountId: "primary"
    };

    await assert.rejects(run(command, ["example.com"]), /browser_session_checkpoint_failed/);
    const runtimeRoot = path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-runtime");
    const retainedProfiles = await readdir(runtimeRoot);
    assert.equal(retainedProfiles.length, 1, "failed encryption must not delete the only profile copy");
    const retainedCookie = await readFile(path.join(runtimeRoot, retainedProfiles[0], "Cookies"), "utf8");
    assert.equal(retainedCookie, "session-cookie-survives-restart");

    await run.flushPendingCheckpoints();
    assert.equal(encryptAttempts, 2, "graceful shutdown must be able to flush a pending profile");
    assert.deepEqual(await readdir(runtimeRoot), []);

    const resumed = await run(command, ["example.com"]);
    assert.equal(resumed.sessionRestored, true, "next request must restore the checkpoint flushed during shutdown");
    assert.equal(resumed.content, "session-cookie-survives-restart");
    assert.equal(encryptAttempts, 3, "one failed checkpoint, one retry, and one new checkpoint");
    assert.deepEqual(await readdir(runtimeRoot), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("Worker never encrypts a browser profile until Chromium confirms context shutdown", async () => {
  const { root, env } = await setup();
  let closeAttempts = 0;
  let encryptAttempts = 0;
  try {
    const base = fakeChromium();
    const chromium = {
      async launchPersistentContext(profileDir, options) {
        const context = await base.launchPersistentContext(profileDir, options);
        return {
          ...context,
          async close() {
            closeAttempts += 1;
            if (closeAttempts === 1) throw new Error("synthetic_chromium_close_failure");
            await context.close();
          }
        };
      },
      async launch() { throw new Error("ephemeral_runner_not_expected"); }
    };
    const run = createVaultBackedBrowserRunner({
      env,
      chromium,
      encryptProfile: async input => {
        encryptAttempts += 1;
        return encryptBrowserProfile(input);
      }
    });
    const command = {
      ownerId,
      url: "https://example.com/account",
      browserProfileUseApproved: true,
      sessionProvider: "chrome",
      sessionAccountId: "primary"
    };

    await assert.rejects(run(command, ["example.com"]), /browser_session_checkpoint_failed/);
    assert.equal(encryptAttempts, 0, "encryption must not race a browser context that failed to close");
    const runtimeRoot = path.join(env.SELF_HOSTED_BROWSER_RUNTIME_DIR, "ai-creative-browser-runtime");
    const retained = await readdir(runtimeRoot);
    assert.equal(retained.length, 1, "the only profile copy must remain private and intact");
    assert.equal(await readFile(path.join(runtimeRoot, retained[0], "Cookies"), "utf8"), "session-cookie-survives-restart");

    await run.flushPendingCheckpoints();
    assert.equal(closeAttempts, 2, "shutdown retry must confirm Chromium closure before checkpointing");
    assert.equal(encryptAttempts, 1);
    assert.deepEqual(await readdir(runtimeRoot), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});



test("interactive onboarding waits until a pending Worker profile is encrypted", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-pending-worker-checkpoint-"));
  const env = {
    CLOUD_BROWSER_SESSION_KEY: key,
    SELF_HOSTED_BROWSER_ALLOWED_HOSTS: "www.instagram.com,instagram.com",
    SELF_HOSTED_BROWSER_SESSION_DIR: path.join(root, "vault"),
    SELF_HOSTED_BROWSER_RUNTIME_DIR: path.join(root, "runtime"),
    SELF_HOSTED_BROWSER_ONBOARDING_TTL_MS: "60000",
    SELF_HOSTED_BROWSER_SESSION_TTL_MS: String(30 * 24 * 60 * 60 * 1000)
  };
  let attempts = 0;
  try {
    const worker = createVaultBackedBrowserRunner({
      env,
      chromium: sharedInteractiveAndWorkerChromium(),
      encryptProfile: async options => {
        attempts += 1;
        if (attempts === 1) throw new Error("synthetic_worker_checkpoint_failure");
        return encryptBrowserProfile(options);
      }
    });
    await assert.rejects(
      () => worker({
        ownerId,
        url: "https://www.instagram.com/",
        browserProfileUseApproved: true,
        sessionProvider: "instagram",
        sessionAccountId: "primary"
      }, ["www.instagram.com"]),
      /browser_session_checkpoint_failed/
    );

    const onboarding = createInteractiveBrowserSessionManager({
      env,
      chromium: sharedInteractiveAndWorkerChromium(),
      hostResolver: async () => []
    });
    await assert.rejects(
      () => onboarding.start({ ownerId, provider: "instagram", accountId: "primary" }),
      /interactive_browser_worker_checkpoint_pending/
    );
    await assert.rejects(
      () => onboarding.revoke({ ownerId, provider: "instagram", accountId: "primary" }),
      /interactive_browser_worker_checkpoint_pending/
    );

    assert.deepEqual(await worker.flushPendingCheckpoints(), { flushed: true });
    assert.equal(attempts, 2);
    const started = await onboarding.start({ ownerId, provider: "instagram", accountId: "primary" });
    await onboarding.finish({ ownerId, sessionId: started.sessionId, ticket: started.ticket });
    assert.deepEqual(await onboarding.revoke({ ownerId, provider: "instagram", accountId: "primary" }), {
      revoked: true, provider: "instagram", accountId: "primary"
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
