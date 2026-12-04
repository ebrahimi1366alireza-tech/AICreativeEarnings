import test from "node:test";
import assert from "node:assert/strict";

const {
  getSocialOAuthProvider,
  buildSocialAuthorizationUrl
} = await import("../lib/social-oauth-providers.mjs");

test("Google and X authorization URLs use PKCE and read-only scopes", () => {
  const env = {
    SOCIAL_GOOGLE_CLIENT_ID: "google-client",
    SOCIAL_GOOGLE_CLIENT_SECRET: "google-secret",
    SOCIAL_X_CLIENT_ID: "x-client",
    SOCIAL_X_CLIENT_SECRET: "x-secret"
  };
  const google = getSocialOAuthProvider("youtube", env);
  const x = getSocialOAuthProvider("x", env);
  const pkce = { challenge: "challenge-value" };
  for (const config of [google, x]) {
    const url = new URL(buildSocialAuthorizationUrl({
      providerConfig: config,
      redirectUri: "https://example.test/api/social/callback/test",
      state: "signed-state",
      pkce
    }));
    assert.equal(url.searchParams.get("code_challenge"), "challenge-value");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("state"), "signed-state");
  }
  assert.ok(google.scopes.includes("https://www.googleapis.com/auth/youtube.readonly"));
  assert.ok(x.scopes.includes("users.read"));
});

test("TikTok web uses client_key and does not send desktop-only PKCE", () => {
  const config = getSocialOAuthProvider("tiktok", {
    SOCIAL_TIKTOK_CLIENT_KEY: "tiktok-key",
    SOCIAL_TIKTOK_CLIENT_SECRET: "tiktok-secret"
  });
  const url = new URL(buildSocialAuthorizationUrl({
    providerConfig: config,
    redirectUri: "https://example.test/callback",
    state: "state",
    pkce: null
  }));
  assert.equal(url.searchParams.get("client_key"), "tiktok-key");
  assert.equal(url.searchParams.get("scope"), "user.info.basic");
  assert.equal(url.searchParams.has("code_challenge"), false);
});

test("Meta providers require an explicit API version and Telegram has no generic OAuth adapter", () => {
  assert.equal(getSocialOAuthProvider("instagram", {
    SOCIAL_META_APP_ID: "meta-id",
    SOCIAL_META_APP_SECRET: "meta-secret"
  }), null);
  assert.equal(getSocialOAuthProvider("telegram", { SOCIAL_TELEGRAM_BOT_TOKEN: "bot-token" }), null);
  const facebook = getSocialOAuthProvider("facebook", {
    SOCIAL_META_APP_ID: "meta-id",
    SOCIAL_META_APP_SECRET: "meta-secret",
    SOCIAL_META_GRAPH_VERSION: "v24.0"
  });
  assert.equal(new URL(facebook.authorizationUrl).hostname, "www.facebook.com");
  assert.ok(facebook.authorizationUrl.includes("/v24.0/"));
});

test("Pinterest token exchange uses HTTP Basic authentication", async () => {
  const config = getSocialOAuthProvider("pinterest", {
    SOCIAL_PINTEREST_APP_ID: "pin-id",
    SOCIAL_PINTEREST_APP_SECRET: "pin-secret"
  });
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), headers: init.headers, body: new URLSearchParams(init.body) };
    return new Response(JSON.stringify({ access_token: "opaque-token" }), { status: 200 });
  };
  try {
    const result = await (await import("../lib/social-oauth-providers.mjs")).exchangeSocialAuthorizationCode({
      providerConfig: config,
      code: "auth-code",
      redirectUri: "https://example.test/callback"
    });
    assert.equal(result.access_token, "opaque-token");
    assert.equal(captured.headers.Authorization, `Basic ${Buffer.from("pin-id:pin-secret").toString("base64")}`);
    assert.equal(captured.body.get("client_secret"), null);
    assert.equal(captured.body.get("grant_type"), "authorization_code");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("OAuth application origin must be a clean HTTPS origin", async () => {
  const { getSocialOAuthBaseUrl } = await import("../lib/social-oauth-providers.mjs");
  assert.equal(getSocialOAuthBaseUrl({ SOCIAL_OAUTH_BASE_URL: "https://app.example.test" }), "https://app.example.test");
  assert.throws(() => getSocialOAuthBaseUrl({ SOCIAL_OAUTH_BASE_URL: "http://evil.example.test" }));
  assert.throws(() => getSocialOAuthBaseUrl({ SOCIAL_OAUTH_BASE_URL: "https://app.example.test/path" }));
});


test("refresh adapter uses provider-specific refresh grant fields and preserves secrets server-side", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify({ access_token: "new-access", expires_in: 3600 }), {
      status: 200, headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const { refreshSocialAccessToken } = await import("../lib/social-oauth-providers.mjs");
    const base = { clientId: "client-id", clientSecret: "client-secret", tokenUrl: "https://oauth.example/token" };
    const x = await refreshSocialAccessToken({
      providerConfig: { ...base, provider: "x" }, refreshToken: "old-refresh"
    });
    assert.equal(x.access_token, "new-access");
    assert.match(calls[0].options.headers.Authorization, /^Basic /);
    assert.match(calls[0].options.body, /grant_type=refresh_token/);
    assert.match(calls[0].options.body, /refresh_token=old-refresh/);
    const tiktok = await refreshSocialAccessToken({
      providerConfig: { ...base, provider: "tiktok" }, refreshToken: "old-refresh"
    });
    assert.equal(tiktok.access_token, "new-access");
    assert.match(calls[1].options.body, /client_key=client-id/);
    assert.match(calls[1].options.body, /client_secret=client-secret/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("refresh adapter refuses providers without a refresh token", async () => {
  const { refreshSocialAccessToken } = await import("../lib/social-oauth-providers.mjs");
  await assert.rejects(
    refreshSocialAccessToken({ providerConfig: { provider: "youtube", clientId: "id", clientSecret: "secret", tokenUrl: "https://example.test/token" } }),
    /refresh token/
  );
});


test("Google revocation sends the access token only to the official revocation endpoint", async () => {
  const { revokeSocialAccessToken } = await import("../lib/social-oauth-providers.mjs");
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return new Response(null, { status: 200 });
  };
  try {
    const result = await revokeSocialAccessToken({
      providerConfig: { provider: "youtube", clientId: "google-id", clientSecret: "google-secret" },
      accessToken: "google-access-token"
    });
    assert.deepEqual(result, { revoked: true, provider: "youtube" });
    assert.equal(captured.url, "https://oauth2.googleapis.com/revoke");
    assert.equal(new URLSearchParams(captured.options.body).get("token"), "google-access-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("TikTok revocation sends client credentials and access token using form encoding", async () => {
  const { revokeSocialAccessToken } = await import("../lib/social-oauth-providers.mjs");
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return new Response("{}", { status: 200 });
  };
  try {
    const result = await revokeSocialAccessToken({
      providerConfig: { provider: "tiktok", clientId: "tiktok-key", clientSecret: "tiktok-secret" },
      accessToken: "tiktok-access-token"
    });
    assert.deepEqual(result, { revoked: true, provider: "tiktok" });
    assert.equal(captured.url, "https://open.tiktokapis.com/v2/oauth/revoke/");
    const form = new URLSearchParams(captured.options.body);
    assert.equal(form.get("client_key"), "tiktok-key");
    assert.equal(form.get("client_secret"), "tiktok-secret");
    assert.equal(form.get("token"), "tiktok-access-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("providers without a verified revocation adapter are reported as local-only", async () => {
  const { revokeSocialAccessToken } = await import("../lib/social-oauth-providers.mjs");
  const result = await revokeSocialAccessToken({
    providerConfig: { provider: "reddit" },
    accessToken: "opaque-token"
  });
  assert.deepEqual(result, {
    revoked: false,
    provider: "reddit",
    reason: "provider_revocation_not_supported"
  });
});
