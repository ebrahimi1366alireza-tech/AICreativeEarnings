import { decryptSocialToken, encryptSocialToken, hashOAuthNonce } from "./social-oauth-security.mjs";

const PROVIDERS = new Set(["instagram","facebook","youtube","discord","x","tiktok","linkedin","reddit","pinterest"]);

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase public API configuration is missing");
  return { url: url.replace(/\/$/, ""), key };
}

async function rpc(functionName, body, accessToken) {
  if (typeof accessToken !== "string" || !accessToken) throw new Error("Authenticated Supabase session is required");
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/rpc/${functionName}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(`Supabase social OAuth operation failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function createOAuthAttempt({ accessToken, userId, provider, nonce, pkceVerifier }) {
  if (!accessToken || !userId || !PROVIDERS.has(provider) || typeof nonce !== "string" || nonce.length < 24) {
    throw new Error("Invalid OAuth attempt");
  }
  const encryptedVerifier = pkceVerifier
    ? encryptSocialToken(pkceVerifier, { userId, provider })
    : null;
  const rows = await rpc("create_social_oauth_attempt", {
    p_provider: provider,
    p_state_nonce_hash: hashOAuthNonce(nonce),
    p_encrypted_pkce_verifier: encryptedVerifier
  }, accessToken);
  if (!Array.isArray(rows) || !rows[0]?.id) throw new Error("OAuth attempt was not persisted");
  return rows[0];
}

export async function consumeOAuthAttempt({ accessToken, provider, nonceHash }) {
  if (!accessToken || !PROVIDERS.has(provider) || !/^[0-9a-f]{64}$/.test(nonceHash || "")) {
    throw new Error("Invalid OAuth attempt lookup");
  }
  const rows = await rpc("consume_social_oauth_attempt", {
    p_provider: provider,
    p_state_nonce_hash: nonceHash
  }, accessToken);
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
  accessToken, userId, provider, providerAccountId, accountLabel, scopes = [],
  accessTokenEncrypted, refreshTokenEncrypted, tokenExpiresAt, refreshTokenExpiresAt
}) {
  if (!accessToken || !userId || !PROVIDERS.has(provider) || typeof providerAccountId !== "string" ||
      !providerAccountId || !accessTokenEncrypted || accessTokenEncrypted.algorithm !== "aes-256-gcm" ||
      accessTokenEncrypted.version !== 1) {
    throw new Error("Invalid social connection record");
  }
  const rows = await rpc("save_social_connection", {
    p_provider: provider,
    p_provider_account_id: providerAccountId,
    p_account_label: typeof accountLabel === "string" ? accountLabel.slice(0, 200) : null,
    p_scopes: Array.isArray(scopes) ? scopes.filter(x => typeof x === "string").slice(0, 100) : [],
    p_access_token_encrypted: accessTokenEncrypted,
    p_refresh_token_encrypted: refreshTokenEncrypted || null,
    p_token_expires_at: tokenExpiresAt || null,
    p_refresh_token_expires_at: refreshTokenExpiresAt || null
  }, accessToken);
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Social connection was not persisted");
  return rows[0];
}

export async function disconnectSocialConnection({ accessToken, provider, providerAccountId }) {
  if (!accessToken || !PROVIDERS.has(provider) || typeof providerAccountId !== "string" || !providerAccountId) {
    throw new Error("Invalid social connection lookup");
  }
  const rows = await rpc("disconnect_social_connection", {
    p_provider: provider,
    p_provider_account_id: providerAccountId
  }, accessToken);
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  return rows[0];
}


export async function getSocialConnectionTokens({ accessToken, provider }) {
  if (!accessToken || !PROVIDERS.has(provider)) throw new Error("Invalid social token lookup");
  const rows = await rpc("get_social_connection_tokens", { p_provider: provider }, accessToken);
  if (!Array.isArray(rows) || !rows.length) return null;
  const row = rows[0];
  return {
    provider: row.provider,
    providerAccountId: row.provider_account_id,
    accountLabel: row.account_label,
    scopes: row.scopes,
    status: row.status,
    accessToken: row.access_token_encrypted
      ? decryptSocialToken(row.access_token_encrypted, { userId: row.owner_id || undefined, provider: row.provider })
      : null,
    accessTokenEncrypted: row.access_token_encrypted,
    refreshTokenEncrypted: row.refresh_token_encrypted,
    tokenExpiresAt: row.token_expires_at,
    refreshTokenExpiresAt: row.refresh_token_expires_at
  };
}

export async function persistRefreshedSocialTokens({
  accessToken, provider, providerAccountId, accessTokenEncrypted,
  refreshTokenEncrypted, tokenExpiresAt, refreshTokenExpiresAt
}) {
  if (!accessToken || !PROVIDERS.has(provider) || !providerAccountId ||
      !accessTokenEncrypted || accessTokenEncrypted.algorithm !== "aes-256-gcm") {
    throw new Error("Invalid refreshed social token record");
  }
  const rows = await rpc("update_social_connection_tokens", {
    p_provider: provider,
    p_provider_account_id: providerAccountId,
    p_access_token_encrypted: accessTokenEncrypted,
    p_refresh_token_encrypted: refreshTokenEncrypted || null,
    p_token_expires_at: tokenExpiresAt || null,
    p_refresh_token_expires_at: refreshTokenExpiresAt || null
  }, accessToken);
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Social token refresh was not persisted");
  return rows[0];
}
