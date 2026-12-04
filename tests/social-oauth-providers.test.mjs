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

test("TikTok uses client_key and comma-delimited scopes", () => {
  const config = getSocialOAuthProvider("tiktok", {
    SOCIAL_TIKTOK_CLIENT_KEY: "tiktok-key",
    SOCIAL_TIKTOK_CLIENT_SECRET: "tiktok-secret"
  });
  const url = new URL(buildSocialAuthorizationUrl({
    providerConfig: config,
    redirectUri: "https://example.test/callback",
    state: "state",
    pkce: { challenge: "challenge" }
  }));
  assert.equal(url.searchParams.get("client_key"), "tiktok-key");
  assert.equal(url.searchParams.get("scope"), "user.info.basic");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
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
