import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export type SocialProvider = "instagram" | "facebook" | "tiktok" | "youtube";
export type EncryptedToken = { algorithm: "aes-256-gcm"; version: "1"; iv: string; ciphertext: string; tag: string };
const CALLBACK_PATH = "/api/social/callback";

export function isSocialProvider(value: string): value is SocialProvider {
  return value === "instagram" || value === "facebook" || value === "tiktok" || value === "youtube";
}

export function socialConfig(provider: SocialProvider) {
  const base = process.env.SOCIAL_OAUTH_BASE_URL?.replace(/\/$/, "");
  const redirectUri = provider === "youtube" && process.env.GOOGLE_REDIRECT_URI
    ? process.env.GOOGLE_REDIRECT_URI
    : base ? `${base}${CALLBACK_PATH}/${provider}` : "";
  const common = Boolean(process.env.SOCIAL_TOKEN_ENCRYPTION_KEY && redirectUri);
  if (provider === "instagram" || provider === "facebook") return {
    configured: Boolean(common && process.env.META_APP_ID && process.env.META_APP_SECRET),
    clientId: process.env.META_APP_ID || "", clientSecret: process.env.META_APP_SECRET || "", redirectUri,
    authorizeUrl: "https://www.facebook.com/v27.0/dialog/oauth",
    scopes: provider === "instagram" ? ["instagram_basic", "pages_show_list", "pages_read_engagement"] : ["pages_show_list", "pages_read_engagement"]
  };
  if (provider === "tiktok") return {
    configured: Boolean(common && process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
    clientId: process.env.TIKTOK_CLIENT_KEY || "", clientSecret: process.env.TIKTOK_CLIENT_SECRET || "", redirectUri,
    authorizeUrl: "https://www.tiktok.com/v2/auth/authorize/",
    scopes: ["user.info.basic"]
  };
  return {
    configured: Boolean(common && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    clientId: process.env.GOOGLE_CLIENT_ID || "", clientSecret: process.env.GOOGLE_CLIENT_SECRET || "", redirectUri,
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scopes: ["openid", "email", "profile", "https://www.googleapis.com/auth/youtube.readonly"]
  };
}

function encryptionKey() {
  const value = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || "";
  const key = /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("social_token_encryption_key_not_configured");
  return key;
}

export function encryptSocialToken(value: string): EncryptedToken {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return {
    algorithm: "aes-256-gcm", version: "1", iv: iv.toString("base64url"),
    ciphertext: ciphertext.toString("base64url"), tag: cipher.getAuthTag().toString("base64url")
  };
}

export function decryptSocialToken(value: EncryptedToken): string {
  if (value.algorithm !== "aes-256-gcm" || value.version !== "1") throw new Error("invalid_encrypted_token");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(value.iv, "base64url"));
  decipher.setAuthTag(Buffer.from(value.tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(value.ciphertext, "base64url")), decipher.final()]).toString("utf8");
}

export function hashOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export function newOAuthState() {
  return randomBytes(32).toString("base64url");
}

export function newPkceVerifier() {
  return randomBytes(32).toString("base64url");
}

export function socialRedirectUrl(result: string, provider: SocialProvider) {
  const base = process.env.SOCIAL_OAUTH_BASE_URL?.replace(/\/$/, "") || "https://ai-creative-earnings.vercel.app";
  const url = new URL("/", base);
  url.searchParams.set("tab", "connections");
  url.searchParams.set("social", result);
  url.searchParams.set("provider", provider);
  return url.toString();
}
