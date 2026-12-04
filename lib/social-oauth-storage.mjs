import { decryptSocialToken } from "./social-oauth-security.mjs";

const PROVIDERS = new Set(["instagram","facebook","youtube","discord","x","tiktok","linkedin","reddit","pinterest"]);

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Server-side Supabase service configuration is missing");
  return { url: url.replace(/\/$/, ""), key };
}

function headers(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra
  };
}

async function rest(path, init = {}) {
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: headers(key, init.headers),
    cache: "no-store"
  });
  const body = await response.text();
  if (!response.ok) {
    const error = new Error(`Supabase social OAuth storage failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body ? JSON.parse(body) : null;
}

export async function createOAuthAttempt({ userId, provider, nonce, pkceVerifier }) {
  if (!userId || !PROVIDERS.has(provider) || typeof nonce !== "string" || nonce.length < 24) {
    throw new Error("Invalid OAuth attempt");
  }
  const { hashOAuthNonce, encryptSocialToken } = await import("./social-oauth-security.mjs");
  const encryptedVerifier = pkceVerifier
    ? encryptSocialToken(pkceVerifier, { userId, provider })
    : null;
  const rows = await rest("social_oauth_attempts?select=id,expires_at", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify([{
      owner_id: userId,
      provider,
      state_nonce_hash: hashOAuthNonce(nonce),
      encrypted_pkce_verifier: encryptedVerifier
    }])
  });
  if (!Array.isArray(rows) || !rows[0]?.id) throw new Error("OAuth attempt was not persisted");
  return rows[0];
}

export async function consumeOAuthAttempt({ provider, nonceHash }) {
  if (!PROVIDERS.has(provider) || !/^[0-9a-f]{64}$/.test(nonceHash || "")) {
    throw new Error("Invalid OAuth attempt lookup");
  }
  const filter = `provider=eq.${encodeURIComponent(provider)}&state_nonce_hash=eq.${nonceHash}&consumed_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id,owner_id,provider,encrypted_pkce_verifier,expires_at`;
  const rows = await rest(`social_oauth_attempts?${filter}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ consumed_at: new Date().toISOString() })
  });
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  const row = rows[0];
  return {
    id: row.id,
    userId: row.owner_id,
    provider: row.provider,
    pkceVerifier: row.encrypted_pkce_verifier
      ? decryptSocialToken(row.encrypted_pkce_verifier, { userId: row.owner_id, provider: row.provider })
      : null
  };
}

export async function saveSocialConnection({
  userId, provider, providerAccountId, accountLabel, scopes = [],
  accessTokenEncrypted, refreshTokenEncrypted, tokenExpiresAt, refreshTokenExpiresAt
}) {
  if (!userId || !PROVIDERS.has(provider) || typeof providerAccountId !== "string" ||
      !providerAccountId || !accessTokenEncrypted || accessTokenEncrypted.algorithm !== "aes-256-gcm") {
    throw new Error("Invalid social connection record");
  }
  const rows = await rest("social_connections?on_conflict=owner_id,provider,provider_account_id&select=id,provider,provider_account_id,account_label,scopes,status,connected_at", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify([{
      owner_id: userId,
      provider,
      provider_account_id: providerAccountId,
      account_label: typeof accountLabel === "string" ? accountLabel.slice(0, 200) : null,
      scopes: Array.isArray(scopes) ? scopes.filter(x => typeof x === "string").slice(0, 100) : [],
      status: "connected",
      access_token_encrypted: accessTokenEncrypted,
      refresh_token_encrypted: refreshTokenEncrypted || null,
      token_expires_at: tokenExpiresAt || null,
      refresh_token_expires_at: refreshTokenExpiresAt || null,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      revoked_at: null,
      last_error_code: null
    }])
  });
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Social connection was not persisted");
  return rows[0];
}
