import { createServer } from "node:https";
import { readFile, mkdir, open, readdir, unlink, lstat, chmod } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { verifyBrowserBridgeRequest, validateBrowserBridgeCommand } from "../supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs";
import { createVaultBackedBrowserRunner, createPinnedHostResolverArgs } from "./session-vault-browser-runner.mjs";
import { claimSessionOnboardingGrant, createSessionOnboardingGrant, revokeSessionOnboardingGrant } from "./session-onboarding-grants.mjs";
import { createInteractiveBrowserSessionManager } from "./interactive-browser-session-manager.mjs";
import { isAllowedBrowserUrl } from "./browser-url-policy.mjs";

const MAX_REQUEST_BYTES = 64 * 1024;
const MAX_PAGE_TEXT = 80_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(status, value) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

function isPrivateIPv4(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a,b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168 || (b === 2 && address.split(".")[2] === "0") || (b === 88 && address.split(".")[2] === "99"))) ||
    (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19 || (b === 51 && address.split(".")[2] === "100"))) ||
    (a === 203 && b === 0 && address.split(".")[2] === "113") || a >= 224;
}

function isPrivateIPv6(address) {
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

async function assertPublicHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("browser_target_host_not_public");
  }
  const literalType = isIP(host);
  const addresses = literalType ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(item => literalType === 4 || isIP(item.address) === 4
    ? isPrivateIPv4(item.address)
    : isPrivateIPv6(item.address))) throw new Error("browser_target_host_not_public");
}

async function ensurePrivateDirectory(directory) {
  const root = resolve(directory);
  const parsed = resolve(root).slice(0, 1) === "/" ? "/" : "";
  const segments = root.slice(parsed.length).split("/").filter(Boolean);
  let current = parsed || ".";
  for (const segment of segments) {
    current = join(current, segment);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("unsafe_nonce_directory");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      try { await mkdir(current, { mode: 0o700 }); }
      catch (createError) { if (createError?.code !== "EEXIST") throw createError; }
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("unsafe_nonce_directory");
    }
  }
  await chmod(root, 0o700);
  return root;
}

export function createPersistentNonceStore(directory, now = () => Date.now()) {
  const root = resolve(directory);
  let rootReady;
  return async (ownerId, nonce, expiresAt) => {
    if (!UUID.test(String(ownerId)) || !/^[A-Za-z0-9_-]{22,96}$/.test(String(nonce))) return false;
    rootReady ||= ensurePrivateDirectory(root);
    await rootReady;
    const name = createHash("sha256").update(ownerId + ":" + nonce).digest("hex") + ".nonce";
    const file = join(root, name);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const handle = await open(file, "wx", 0o600);
        try { await handle.writeFile(String(expiresAt)); await handle.sync(); } finally { await handle.close(); }
        return true;
      } catch (error) {
        if (error?.code !== "EEXIST") throw error;
        let storedExpiry = 0;
        try { storedExpiry = Number(await readFile(file, "utf8")); } catch {}
        if (!Number.isFinite(storedExpiry) || storedExpiry >= now()) return false;
        try { await unlink(file); } catch {}
      }
    }
    return false;
  };
}

async function runPublicReadOnlyPage(command, allowedHosts) {
  const { chromium } = await import("playwright");
  const allowed = new Set(allowedHosts);
  await assertPublicHost(new URL(command.url).hostname);
  const resolverArgs = await createPinnedHostResolverArgs(allowedHosts);
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", ...resolverArgs] });
  let context;
  try {
    context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
    await context.route("**/*", async route => {
      try {
        const url = new URL(route.request().url());
        if (!isAllowedBrowserUrl(url, allowed) || !["GET", "HEAD"].includes(route.request().method())) return await route.abort("blockedbyclient");
        await assertPublicHost(url.hostname);
        return await route.continue();
      } catch {
        return await route.abort("blockedbyclient");
      }
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(20_000);
    page.setDefaultTimeout(7_500);
    page.on("dialog", dialog => dialog.dismiss().catch(() => {}));
    page.on("popup", popup => popup.close().catch(() => {}));
    await page.goto(command.url, { waitUntil: "domcontentloaded" });
    const finalUrl = new URL(page.url());
    if (!isAllowedBrowserUrl(finalUrl, allowed)) {
      throw new Error("browser_final_host_not_allowed");
    }
    const title = (await page.title()).slice(0, 300);
    const content = (await page.locator("body").innerText()).slice(0, MAX_PAGE_TEXT);
    return { ok: true, readOnly: true, content, finalUrl: finalUrl.toString(), title, steps: 1, runId: randomUUID() };
  } finally {
    if (context) await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

export function createBrowserRelayHandler({ secret, allowedOwnerIds, allowedHosts, consumeNonce, grantStoreDir = process.env.SELF_HOSTED_BROWSER_GRANT_DIR, browserRunner = createVaultBackedBrowserRunner(), interactiveBrowserManager = null, now = () => Date.now() }) {
  const owners = new Set((allowedOwnerIds || []).filter(value => UUID.test(String(value))));
  const hosts = [...new Set((allowedHosts || []).map(value => String(value).toLowerCase()).filter(value => /^[a-z0-9.-]{1,253}$/.test(value)))];
  let activeBrowserOperations = 0;
  const maxConcurrentBrowserOperations = 2;
  async function withBrowserOperation(operation) {
    if (activeBrowserOperations >= maxConcurrentBrowserOperations) return { limited: true };
    activeBrowserOperations += 1;
    try { return { limited: false, value: await operation() }; }
    finally { activeBrowserOperations -= 1; }
  }
  return async request => {
    if (request.method !== "POST") return json(405, { ok: false, reason: "method_not_allowed" });
    const url = new URL(request.url);
    if (!["/v1/execute", "/v1/health", "/v1/session/onboarding/grants", "/v1/session/onboarding/claim", "/v1/session/onboarding/revoke", "/v1/session/onboarding/start", "/v1/session/onboarding/screenshot", "/v1/session/onboarding/input", "/v1/session/onboarding/finish", "/v1/session/revoke"].includes(url.pathname) || url.search) return json(404, { ok: false, reason: "route_not_found" });
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BYTES) return json(413, { ok: false, reason: "request_too_large" });
    const ownerId = request.headers.get("x-browser-bridge-owner") || "";
    if (!owners.has(ownerId)) return json(403, { ok: false, reason: "owner_not_allowed" });
    const verified = await verifyBrowserBridgeRequest({
      secret, request: { method: request.method, path: url.pathname, headers: request.headers },
      body: rawBody, allowedOwnerId: ownerId, now: now(), consumeNonce
    });
    if (!verified.ok) return json(401, { ok: false, reason: verified.reason });
    let payload;
    try { payload = JSON.parse(rawBody); } catch { return json(400, { ok: false, reason: "invalid_json" }); }
    if (url.pathname === "/v1/health") {
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json(400, { ok: false, reason: "health_check_invalid" });
      const keys = Object.keys(payload).sort();
      if (keys.join(",") !== "action,ownerId,protocolVersion" ||
          payload.action !== "health_check" || payload.protocolVersion !== 1 || payload.ownerId !== ownerId) {
        return json(400, { ok: false, reason: "health_check_invalid" });
      }
      return json(200, { ok: true, status: "healthy", protocolVersion: 1 });
    }
    if (url.pathname === "/v1/session/revoke") {
      const keys = payload && typeof payload === "object" && !Array.isArray(payload) ? Object.keys(payload).sort().join(",") : "";
      if (keys !== "accountId,action,ownerId,protocolVersion,provider" ||
          payload.action !== "revoke_session" || typeof payload.provider !== "string" || typeof payload.accountId !== "string") {
        return json(400, { ok: false, reason: "session_revoke_request_invalid" });
      }
      if (!interactiveBrowserManager || typeof interactiveBrowserManager.revoke !== "function") {
        return json(503, { ok: false, reason: "interactive_browser_not_configured" });
      }
      try {
        const operation = await withBrowserOperation(() => interactiveBrowserManager.revoke({
          ownerId, provider: payload.provider, accountId: payload.accountId
        }));
        if (operation.limited) return json(429, { ok: false, reason: "browser_operation_capacity_reached" });
        return json(200, { ok: true, revoked: operation.value.revoked === true });
      } catch {
        return json(503, { ok: false, reason: "session_revoke_failed" });
      }
    }
    if (url.pathname.startsWith("/v1/session/onboarding/")) {
      if (typeof grantStoreDir !== "string" || !grantStoreDir.startsWith("/")) {
        return json(503, { ok: false, reason: "session_onboarding_store_unavailable" });
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
          payload.protocolVersion !== 1 || payload.ownerId !== ownerId) {
        return json(400, { ok: false, reason: "session_onboarding_request_invalid" });
      }
      try {
        if (url.pathname === "/v1/session/onboarding/grants") {
          const keys = Object.keys(payload).sort().join(",");
          if ((keys !== "accountId,action,ownerId,protocolVersion,provider" && keys !== "accountId,action,ownerId,protocolVersion,provider,ttlMs") ||
              payload.action !== "create_grant" ||
              typeof payload.provider !== "string" || typeof payload.accountId !== "string" ||
              (payload.ttlMs !== undefined && !Number.isSafeInteger(payload.ttlMs))) {
            return json(400, { ok: false, reason: "session_onboarding_create_invalid" });
          }
          const grant = await createSessionOnboardingGrant({
            storeDir: grantStoreDir, ownerId, provider: payload.provider,
            accountId: payload.accountId, ttlMs: payload.ttlMs ?? 300_000, now: now()
          });
          return json(201, { ok: true, grant });
        }
        if (url.pathname === "/v1/session/onboarding/claim") {
          const keys = Object.keys(payload).sort().join(",");
          if (keys !== "action,ownerId,protocolVersion,token" || payload.action !== "claim_grant" || typeof payload.token !== "string") {
            return json(400, { ok: false, reason: "session_onboarding_claim_invalid" });
          }
          const result = await claimSessionOnboardingGrant({ storeDir: grantStoreDir, token: payload.token, expectedOwnerId: ownerId, now: now() });
          if (!result.ok) return json(401, { ok: false, reason: result.reason });
          return json(200, { ok: true, grant: { ownerId: result.ownerId, provider: result.provider, accountId: result.accountId, expiresAt: result.expiresAt } });
        }
        if (url.pathname === "/v1/session/onboarding/start") {
          const keys = Object.keys(payload).sort().join(",");
          if (keys !== "action,ownerId,protocolVersion,token" || payload.action !== "start_session" || typeof payload.token !== "string") {
            return json(400, { ok: false, reason: "session_onboarding_start_invalid" });
          }
          if (!interactiveBrowserManager) return json(503, { ok: false, reason: "interactive_browser_not_configured" });
          const operation = await withBrowserOperation(async () => {
            const grant = await claimSessionOnboardingGrant({ storeDir: grantStoreDir, token: payload.token, expectedOwnerId: ownerId, now: now() });
            if (!grant.ok) return { grantError: grant.reason };
            return { session: await interactiveBrowserManager.start({
              ownerId, provider: grant.provider, accountId: grant.accountId
            }) };
          });
          if (operation.limited) return json(429, { ok: false, reason: "browser_operation_capacity_reached" });
          if (operation.value.grantError) return json(401, { ok: false, reason: operation.value.grantError });
          return json(200, { ok: true, session: operation.value.session });
        }
        if (url.pathname === "/v1/session/onboarding/screenshot") {
          const keys = Object.keys(payload).sort().join(",");
          if (keys !== "action,ownerId,protocolVersion,sessionId,ticket" || payload.action !== "capture_screenshot" ||
              typeof payload.sessionId !== "string" || typeof payload.ticket !== "string") {
            return json(400, { ok: false, reason: "session_onboarding_screenshot_invalid" });
          }
          if (!interactiveBrowserManager) return json(503, { ok: false, reason: "interactive_browser_not_configured" });
          const operation = await withBrowserOperation(() => interactiveBrowserManager.screenshot({ ownerId, sessionId: payload.sessionId, ticket: payload.ticket }));
          if (operation.limited) return json(429, { ok: false, reason: "browser_operation_capacity_reached" });
          const snapshot = operation.value;
          return json(200, { ok: true, screenshot: snapshot.screenshot, expiresAt: snapshot.expiresAt });
        }
        if (url.pathname === "/v1/session/onboarding/input") {
          const allowedKeys = new Set(["action", "ownerId", "protocolVersion", "sessionId", "ticket", "inputAction", "x", "y", "text", "key", "deltaX", "deltaY", "url"]);
          const keys = Object.keys(payload);
          if (keys.some(key => !allowedKeys.has(key)) ||
              !["action", "ownerId", "protocolVersion", "sessionId", "ticket", "inputAction"].every(key => Object.hasOwn(payload, key)) ||
              payload.action !== "perform_input" || typeof payload.sessionId !== "string" ||
              typeof payload.ticket !== "string" || typeof payload.inputAction !== "string") {
            return json(400, { ok: false, reason: "session_onboarding_input_invalid" });
          }
          if (!interactiveBrowserManager) return json(503, { ok: false, reason: "interactive_browser_not_configured" });
          const operation = await withBrowserOperation(() => interactiveBrowserManager.input({
            ownerId, sessionId: payload.sessionId, ticket: payload.ticket,
            action: payload.inputAction, x: payload.x, y: payload.y, text: payload.text,
            key: payload.key, deltaX: payload.deltaX, deltaY: payload.deltaY, url: payload.url
          }));
          if (operation.limited) return json(429, { ok: false, reason: "browser_operation_capacity_reached" });
          return json(200, { ok: true, screenshot: operation.value });
        }
        if (url.pathname === "/v1/session/onboarding/finish") {
          const keys = Object.keys(payload).sort().join(",");
          if (keys !== "action,ownerId,protocolVersion,sessionId,ticket" || payload.action !== "finish_session" ||
              typeof payload.sessionId !== "string" || typeof payload.ticket !== "string") {
            return json(400, { ok: false, reason: "session_onboarding_finish_invalid" });
          }
          if (!interactiveBrowserManager) return json(503, { ok: false, reason: "interactive_browser_not_configured" });
          const operation = await withBrowserOperation(() => interactiveBrowserManager.finish({ ownerId, sessionId: payload.sessionId, ticket: payload.ticket }));
          if (operation.limited) return json(429, { ok: false, reason: "browser_operation_capacity_reached" });
          return json(200, { ok: true, result: operation.value });
        }
        const keys = Object.keys(payload).sort().join(",");
        if (keys !== "action,ownerId,protocolVersion,token" || payload.action !== "revoke_grant" || typeof payload.token !== "string") {
          return json(400, { ok: false, reason: "session_onboarding_revoke_invalid" });
        }
        const result = await revokeSessionOnboardingGrant({ storeDir: grantStoreDir, token: payload.token, expectedOwnerId: ownerId });
        return json(200, { ok: true, revoked: result.revoked });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "interactive_browser_session_unauthorized") {
          return json(401, { ok: false, reason: "session_onboarding_session_unauthorized" });
        }
        if (message.startsWith("interactive_browser_")) {
          const invalid = /_(invalid|unsupported|denied|not_allowed)$/.test(message);
          return json(invalid ? 400 : 503, {
            ok: false,
            reason: invalid ? "session_onboarding_input_invalid" : "session_onboarding_session_unavailable"
          });
        }
        const reason = /^session_onboarding_[a-z_]+$/.test(message)
          ? message : "session_onboarding_operation_failed";
        const invalid = /_(invalid|unsupported|denied|not_allowed)$/.test(reason);
        return json(invalid ? 400 : 503, { ok: false, reason });
      }
    }
    const checked = validateBrowserBridgeCommand(payload, { ownerId, allowedHosts: hosts, now: now() });
    if (!checked.ok || payload.readOnly !== true || payload.protocolVersion !== 1 || payload.action !== "navigate") {
      return json(400, { ok: false, reason: checked.reason || "read_only_navigation_required" });
    }
    try {
      const operation = await withBrowserOperation(() => browserRunner(checked.command, hosts));
      if (operation.limited) return json(429, { ok: false, reason: "browser_operation_capacity_reached" });
      const result = operation.value;
      if (result?.ok !== true || result.readOnly !== true || typeof result.content !== "string" ||
          result.content.length > MAX_PAGE_TEXT || !hosts.includes(new URL(result.finalUrl).hostname.toLowerCase())) {
        return json(502, { ok: false, reason: "browser_result_validation_failed" });
      }
      return json(200, result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "browser_session_expired_reauthentication_required") {
        return json(409, { ok: false, reason: "browser_session_expired_reauthentication_required", reauthenticationRequired: true });
      }
      const reason = message === "browser_target_host_not_public"
        ? "browser_target_host_not_public"
        : "browser_execution_failed";
      return json(502, { ok: false, reason });
    }
  };
}

async function readNodeRequest(request, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("request_too_large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function configureRelayServerLimits(server) {
  if (!server || typeof server !== "object") {
    throw new Error("browser_relay_http_server_invalid");
  }
  // Bound unauthenticated connection and request-header occupancy before HMAC
  // verification, while leaving enough time for the small signed JSON payloads.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 100;
  server.maxConnections = 64;
  return server;
}

export async function startSelfHostedBrowserRelay(env = process.env) {
  if (env.SELF_HOSTED_BROWSER_RELAY_ENABLED !== "true") throw new Error("self_hosted_browser_relay_disabled");
  const secretFile = String(env.SELF_HOSTED_BROWSER_RELAY_SECRET_FILE || "");
  const secret = String(env.SELF_HOSTED_BROWSER_RELAY_SECRET || (secretFile ? await readFile(secretFile, "utf8") : "")).trim();
  if (env === process.env) delete process.env.SELF_HOSTED_BROWSER_RELAY_SECRET;
  const allowedOwnerIds = String(env.SELF_HOSTED_BROWSER_ALLOWED_OWNER_IDS || "").split(",").map(v => v.trim()).filter(Boolean);
  const allowedHosts = String(env.SELF_HOSTED_BROWSER_ALLOWED_HOSTS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  const certPath = String(env.SELF_HOSTED_BROWSER_TLS_CERT || "");
  const keyPath = String(env.SELF_HOSTED_BROWSER_TLS_KEY || "");
  if (secret.length < 32 || !allowedOwnerIds.length || !allowedHosts.length || !certPath || !keyPath) {
    throw new Error("self_hosted_browser_relay_configuration_incomplete");
  }
  const interactiveBrowserManager = createInteractiveBrowserSessionManager({ env });
  const browserRunner = createVaultBackedBrowserRunner({ env });
  const handler = createBrowserRelayHandler({
    secret, allowedOwnerIds, allowedHosts,
    consumeNonce: createPersistentNonceStore(env.SELF_HOSTED_BROWSER_NONCE_DIR || "./.browser-relay-nonces"),
    grantStoreDir: env.SELF_HOSTED_BROWSER_GRANT_DIR || "/var/lib/ai-creative-browser/grants",
    browserRunner,
    interactiveBrowserManager
  });
  const server = createServer({ cert: await readFile(certPath), key: await readFile(keyPath) }, async (req, res) => {
    try {
      const body = await readNodeRequest(req, MAX_REQUEST_BYTES);
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) value.forEach(item => headers.append(key, item));
        else if (typeof value === "string") headers.set(key, value);
      }
      const request = new Request("https://" + (req.headers.host || "localhost") + (req.url || "/"), {
        method: req.method, headers, ...(req.method === "GET" || req.method === "HEAD" ? {} : { body })
      });
      const response = await handler(request);
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      res.end(await response.text());
    } catch (error) {
      res.writeHead(error?.message === "request_too_large" ? 413 : 400, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ ok: false, reason: error?.message || "request_failed" }));
    }
  });
  configureRelayServerLimits(server);
  const host = String(env.SELF_HOSTED_BROWSER_RELAY_BIND || "127.0.0.1");
  const port = Number(env.SELF_HOSTED_BROWSER_RELAY_PORT || 8443);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("self_hosted_browser_relay_port_invalid");
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolveListen);
  });
  const shutdown = createGracefulRelayShutdown({
    server,
    interactiveBrowserManager,
    browserRunner,
    exit: code => process.exit(code)
  });
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  return server;
}

export function createGracefulRelayShutdown({
  server,
  interactiveBrowserManager,
  browserRunner = null,
  exit = code => process.exit(code),
  retryDelayMs = 1_000,
  sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms))
} = {}) {
  if (!server || typeof server.close !== "function" ||
      !interactiveBrowserManager || typeof interactiveBrowserManager.closeAll !== "function" ||
      typeof exit !== "function" || !Number.isSafeInteger(retryDelayMs) || retryDelayMs < 0 ||
      typeof sleep !== "function") {
    throw new Error("browser_relay_shutdown_configuration_invalid");
  }
  let shuttingDown = false;
  return async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    // Keep the HTTPS listener alive while a failed encrypted checkpoint is
    // retried. This lets an owner retry a failed save instead of losing the
    // only profile copy when the runtime directory is ephemeral.
    let retryAttempt = 0;
    while (true) {
      try {
        await interactiveBrowserManager.closeAll();
        if (typeof browserRunner?.flushPendingCheckpoints === "function") {
          await browserRunner.flushPendingCheckpoints();
        }
        break;
      } catch {
        const delay = Math.min(retryDelayMs * (2 ** Math.min(retryAttempt, 4)), 15_000);
        retryAttempt += 1;
        await sleep(delay);
      }
    }
    await new Promise((resolveClosed, rejectClose) => {
      server.close(error => error ? rejectClose(error) : resolveClosed());
    });
    exit(0);
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startSelfHostedBrowserRelay().then(server => {
    const address = server.address();
    process.stdout.write("Self-hosted browser relay listening on " + JSON.stringify(address) + "\n");
  }).catch(error => {
    process.stderr.write((error instanceof Error ? error.message : "relay_start_failed") + "\n");
    process.exitCode = 1;
  });
}
