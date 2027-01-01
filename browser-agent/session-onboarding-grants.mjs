import { createHash, randomBytes } from "node:crypto";
import { chmod, lstat, mkdir, open, readFile, rm } from "node:fs/promises";
import path from "node:path";

const OWNER = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PART = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const TOKEN = /^[A-Za-z0-9_-]{40,64}$/;
const DEFAULT_TTL_MS = 5 * 60_000;
const MAX_TTL_MS = 10 * 60_000;

function digest(token) { return createHash("sha256").update(token, "utf8").digest("hex"); }
function safeScope(value, field) {
  if (typeof value !== "string" || !PART.test(value)) throw new Error("session_onboarding_" + field + "_invalid");
  return value;
}
async function ensurePrivateDirectory(directory) {
  if (typeof directory !== "string" || !directory.trim() || !path.isAbsolute(directory)) {
    throw new Error("session_onboarding_store_directory_invalid");
  }
  const resolved = path.resolve(directory);
  if (resolved === path.parse(resolved).root) {
    throw new Error("session_onboarding_store_directory_invalid");
  }
  const parsed = path.parse(resolved);
  const segments = resolved.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("session_onboarding_unsafe_directory");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      try { await mkdir(current, { mode: 0o700 }); }
      catch (createError) { if (createError?.code !== "EEXIST") throw createError; }
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("session_onboarding_unsafe_directory");
    }
  }
  await chmod(resolved, 0o700);
  return resolved;
}
async function writeExclusive(file, value) {
  const handle = await open(file, "wx", 0o600);
  try { await handle.writeFile(value, "utf8"); await handle.sync(); }
  finally { await handle.close(); }
}

/** Short-lived single-use bearer grant. Only its digest is persisted. This does not expose a URL or import cookies. */
export async function createSessionOnboardingGrant({ storeDir, ownerId, provider = "chrome", accountId = "primary", now = Date.now(), ttlMs = DEFAULT_TTL_MS }) {
  if (typeof ownerId !== "string" || !OWNER.test(ownerId)) throw new Error("session_onboarding_owner_invalid");
  const safeProvider = safeScope(provider, "provider");
  const safeAccount = safeScope(accountId, "account");
  if (!Number.isSafeInteger(now) || now < 1) throw new Error("session_onboarding_clock_invalid");
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 30_000 || ttlMs > MAX_TTL_MS) throw new Error("session_onboarding_ttl_invalid");
  const root = await ensurePrivateDirectory(storeDir);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = digest(token);
  const expiresAt = now + ttlMs;
  await writeExclusive(path.join(root, tokenHash + ".grant"), JSON.stringify({ version: 1, ownerId, provider: safeProvider, accountId: safeAccount, createdAt: now, expiresAt }));
  return { token, expiresAt, provider: safeProvider, accountId: safeAccount };
}

/** Atomically claims a bearer grant once. The caller must keep the token out of logs and bind it to an owner-controlled HTTPS flow. */
export async function claimSessionOnboardingGrant({ storeDir, token, expectedOwnerId, now = Date.now() }) {
  if (typeof token !== "string" || !TOKEN.test(token)) return { ok: false, reason: "grant_invalid" };
  if (!Number.isSafeInteger(now) || now < 1) return { ok: false, reason: "grant_clock_invalid" };
  const root = await ensurePrivateDirectory(storeDir);
  const tokenHash = digest(token);
  const grantFile = path.join(root, tokenHash + ".grant");
  let record;
  try {
    const info = await lstat(grantFile);
    if (!info.isFile() || info.isSymbolicLink()) return { ok: false, reason: "grant_invalid" };
    record = JSON.parse(await readFile(grantFile, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT" || error instanceof SyntaxError) return { ok: false, reason: "grant_not_found" };
    throw error;
  }
  if (record?.version !== 1 || !OWNER.test(String(record.ownerId || "")) || !PART.test(String(record.provider || "")) ||
      !PART.test(String(record.accountId || "")) || !Number.isSafeInteger(record.expiresAt)) return { ok: false, reason: "grant_invalid" };
  if (expectedOwnerId !== undefined && record.ownerId !== expectedOwnerId) return { ok: false, reason: "grant_owner_mismatch" };
  if (record.expiresAt <= now) {
    await rm(grantFile, { force: true });
    return { ok: false, reason: "grant_expired" };
  }
  try {
    await writeExclusive(path.join(root, tokenHash + ".claimed"), JSON.stringify({ claimedAt: now, expiresAt: record.expiresAt }));
  } catch (error) {
    if (error?.code === "EEXIST") return { ok: false, reason: "grant_already_claimed" };
    throw error;
  }
  return { ok: true, ownerId: record.ownerId, provider: record.provider, accountId: record.accountId, expiresAt: record.expiresAt };
}

export async function revokeSessionOnboardingGrant({ storeDir, token, expectedOwnerId }) {
  if (typeof token !== "string" || !TOKEN.test(token)) return { revoked: false, reason: "grant_invalid" };
  const root = await ensurePrivateDirectory(storeDir);
  const tokenHash = digest(token);
  if (expectedOwnerId !== undefined) {
    const grantFile = path.join(root, tokenHash + ".grant");
    try {
      const info = await lstat(grantFile);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error("session_onboarding_unsafe_record");
      const record = JSON.parse(await readFile(grantFile, "utf8"));
      if (record?.ownerId !== expectedOwnerId) return { revoked: false, reason: "grant_owner_mismatch" };
    } catch (error) {
      if (error?.code === "ENOENT") return { revoked: false };
      if (error instanceof SyntaxError) return { revoked: false };
      throw error;
    }
  }
  let existed = false;
  for (const suffix of [".grant", ".claimed"]) {
    const file = path.join(root, tokenHash + suffix);
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error("session_onboarding_unsafe_record");
      await rm(file, { force: true });
      existed = true;
    } catch (error) { if (error?.code !== "ENOENT") throw error; }
  }
  return { revoked: existed };
}
