import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type SocialProvider = "instagram" | "tiktok" | "youtube";
const CALLBACK_PATH = "/api/social/callback";

export function isSocialProvider(value: string): value is SocialProvider {
  return value === "instagram" || value === "tiktok" || value === "youtube";
}

export function socialConfig(provider: SocialProvider) {
  const base = process.env.SOCIAL_OAUTH_BASE_URL?.replace(/\/$/, "");
  const redirectUri = base ? `${base}${CALLBACK_PATH}/${provider}` : "";
  if (provider === "instagram") {
    return {
      configured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.SOCIAL_OAUTH_STATE_SECRET && process.env.SOCIAL_TOKEN_ENCRYPTION_KEY && redirectUri),
      clientId: process.env.META_APP_ID || "",
      clientSecret: process.env.META_APP_SECRET || "",
      redirectUri,
      authorizeUrl: "https://www.facebook.com/v27.0/dialog/oauth",
      scopes: ["instagram_basic", "pages_show_list", "pages_read_engagement"]
    };
  }
  if (provider === "tiktok") {
    return {
      configured: Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET && process.env.SOCIAL_OAUTH_STATE_SECRET && process.env.SOCIAL_TOKEN_ENCRYPTION_KEY && redirectUri),
      clientId: process.env.TIKTOK_CLIENT_KEY || "",
      clientSecret: process.env.TIKTOK_CLIENT_SECRET || "",
      redirectUri,
      authorizeUrl: "https://www.tiktok.com/v2/auth/authorize/",
      scopes: ["user.info.basic"]
    };
  }
  return {
    configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.SOCIAL_OAUTH_STATE_SECRET && process.env.SOCIAL_TOKEN_ENCRYPTION_KEY && redirectUri),
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri: process.env.GOOGLE_REDIRECT_URI || redirectUri,
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scopes: ["openid", "email", "profile", "https://www.googleapis.com/auth/youtube.readonly"]
  };
}

function stateSecret() {
  const value = process.env.SOCIAL_OAUTH_STATE_SECRET;
  if (!value || value.length < 32) throw new Error("SOCIAL_OAUTH_STATE_SECRET is not configured");
  return value;
}

export function signOAuthState(payload: object) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", stateSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyOAuthState(value: string) {
  const [encoded, signature, extra] = value.split(".");
  if (!encoded || !signature || extra) return null;
  const expected = createHmac("sha256", stateSecret()).update(encoded).digest();
  let received: Buffer;
  try { received = Buffer.from(signature, "base64url"); } catch { return null; }
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload || typeof payload !== "object" || typeof payload.userId !== "string" || typeof payload.provider !== "string" || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload as { userId: string; provider: SocialProvider; exp: number };
  } catch { return null; }
}

function encryptionKey() {
  const value = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || "";
  let key: Buffer;
  try {
    key = /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  } catch { key = Buffer.alloc(0); }
  if (key.length !== 32) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY must be a 32-byte base64 or 64-character hex key");
  return key;
}

export function encryptSocialToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString("base64url")).join(".");
}

export function decryptSocialToken(value: string) {
  const [iv, tag, ciphertext] = value.split(".").map(part => Buffer.from(part, "base64url"));
  if (!iv || !tag || !ciphertext || iv.length !== 12 || tag.length !== 16) throw new Error("Invalid encrypted social token");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function socialRedirectUrl(result: string, provider: SocialProvider) {
  const base = process.env.SOCIAL_OAUTH_BASE_URL?.replace(/\/$/, "") || "";
  const url = new URL("/", base || "https://ai-creative-earnings.vercel.app");
  url.searchParams.set("tab", "connections");
  url.searchParams.set("social", result);
  url.searchParams.set("provider", provider);
  return url.toString();
}
