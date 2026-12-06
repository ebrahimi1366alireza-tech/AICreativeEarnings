import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const STATE_TTL_MS = 10 * 60 * 1000;
const KEY_BYTES = 32;

function requiredSecret(name, minLength = 32) {
  const value = process.env[name];
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") < minLength) {
    throw new Error(`${name} must be configured with at least ${minLength} bytes`);
  }
  return value;
}

function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid encoded value");
  return Buffer.from(value, "base64url");
}

export function createOAuthState({ provider, userId, now = Date.now() }) {
  if (!/^[a-z][a-z0-9_-]{1,31}$/.test(provider) || typeof userId !== "string" || !userId) {
    throw new Error("Invalid OAuth state context");
  }
  const payload = Buffer.from(JSON.stringify({
    v: 1,
    provider,
    userId,
    issuedAt: now,
    nonce: randomBytes(24).toString("base64url")
  })).toString("base64url");
  const signature = createHmac("sha256", requiredSecret("SOCIAL_OAUTH_STATE_SECRET"))
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyOAuthState(state, { provider, userId, now = Date.now() }) {
  if (typeof state !== "string" || state.length > 2048) return false;
  const parts = state.split(".");
  if (parts.length !== 2) return false;
  let supplied;
  try { supplied = decodeBase64Url(parts[1]); } catch { return false; }
  const expected = createHmac("sha256", requiredSecret("SOCIAL_OAUTH_STATE_SECRET"))
    .update(parts[0])
    .digest();
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  try {
    const payload = JSON.parse(decodeBase64Url(parts[0]).toString("utf8"));
    return payload.v === 1 &&
      payload.provider === provider &&
      payload.userId === userId &&
      Number.isFinite(payload.issuedAt) &&
      now >= payload.issuedAt &&
      now - payload.issuedAt <= STATE_TTL_MS &&
      typeof payload.nonce === "string" &&
      payload.nonce.length >= 24;
  } catch {
    return false;
  }
}

export function readOAuthStateContext(state, { provider, now = Date.now() }) {
  if (typeof state !== "string" || state.length > 2048) return null;
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  let supplied;
  try { supplied = decodeBase64Url(parts[1]); } catch { return null; }
  const expected = createHmac("sha256", requiredSecret("SOCIAL_OAUTH_STATE_SECRET"))
    .update(parts[0])
    .digest();
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const payload = JSON.parse(decodeBase64Url(parts[0]).toString("utf8"));
    if (payload.v !== 1 || payload.provider !== provider || typeof payload.userId !== "string" ||
        !payload.userId || !Number.isFinite(payload.issuedAt) || now < payload.issuedAt ||
        now - payload.issuedAt > STATE_TTL_MS || typeof payload.nonce !== "string" ||
        payload.nonce.length < 24) return null;
    return { userId: payload.userId, nonce: payload.nonce, issuedAt: payload.issuedAt };
  } catch {
    return null;
  }
}

export function readVerifiedOAuthState(state, { provider, userId, now = Date.now() }) {
  if (typeof state !== "string" || state.length > 2048) return null;
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  let supplied;
  try { supplied = decodeBase64Url(parts[1]); } catch { return null; }
  const expected = createHmac("sha256", requiredSecret("SOCIAL_OAUTH_STATE_SECRET"))
    .update(parts[0])
    .digest();
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const payload = JSON.parse(decodeBase64Url(parts[0]).toString("utf8"));
    if (payload.v !== 1 || payload.provider !== provider || payload.userId !== userId ||
        !Number.isFinite(payload.issuedAt) || now < payload.issuedAt ||
        now - payload.issuedAt > STATE_TTL_MS || typeof payload.nonce !== "string") return null;
    return { nonce: payload.nonce, issuedAt: payload.issuedAt };
  } catch {
    return null;
  }
}

export function hashOAuthNonce(nonce) {
  if (typeof nonce !== "string" || nonce.length < 24 || nonce.length > 128) {
    throw new Error("Invalid OAuth nonce");
  }
  return createHash("sha256").update(nonce).digest("hex");
}

export function createPkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge, method: "S256" };
}

function encryptionKey() {
  const raw = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;
  if (typeof raw !== "string") throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY is not configured");
  const key = Buffer.from(raw, "base64");
  if (key.length !== KEY_BYTES) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  return key;
}

export function encryptSocialToken(plaintext, { userId, provider }) {
  if (typeof plaintext !== "string" || !plaintext || typeof userId !== "string" || !userId || typeof provider !== "string" || !provider) {
    throw new Error("Invalid token encryption context");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(`social-token:v1:${userId}:${provider}`, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    version: 1,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    tag: cipher.getAuthTag().toString("base64")
  };
}

export function decryptSocialToken(envelope, { userId, provider }) {
  if (!envelope || envelope.version !== 1 || envelope.algorithm !== "aes-256-gcm") {
    throw new Error("Unsupported encrypted token envelope");
  }
  const iv = Buffer.from(envelope.iv, "base64");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64");
  const tag = Buffer.from(envelope.tag, "base64");
  if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) throw new Error("Invalid encrypted token envelope");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAAD(Buffer.from(`social-token:v1:${userId}:${provider}`, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
