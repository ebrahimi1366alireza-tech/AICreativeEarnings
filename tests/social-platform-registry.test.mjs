import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { SOCIAL_PLATFORM_REGISTRY, getSocialProviderReadiness } from "../lib/social-platform-registry.mjs";

const secureEnvironment = {
  SOCIAL_OAUTH_BASE_URL: "https://app.example.test",
  SOCIAL_OAUTH_STATE_SECRET: "state-secret-with-more-than-thirty-two-bytes-123",
  SOCIAL_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  NEXT_PUBLIC_SUPABASE_URL: "https://supabase.example.test",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key"
};

test("social registry covers exactly the ten selected platforms", () => {
  assert.deepEqual(SOCIAL_PLATFORM_REGISTRY.map(item => item.id), [
    "instagram", "facebook", "youtube", "discord", "x", "tiktok", "linkedin", "reddit", "pinterest", "telegram"
  ]);
});

test("missing provider credentials never mark an account connected", () => {
  const statuses = getSocialProviderReadiness({});
  assert.equal(statuses.length, 10);
  assert.ok(statuses.every(item => item.connectionState === "disconnected"));
  assert.ok(statuses.every(item => !("clientSecret" in item) && !("token" in item)));
});

test("Instagram and Facebook require their separate app credentials, graph version, and server security configuration", () => {
  const incomplete = getSocialProviderReadiness({
    ...secureEnvironment,
    SOCIAL_META_APP_ID: "facebook-public-id",
    SOCIAL_META_APP_SECRET: "facebook-server-secret",
    SOCIAL_META_GRAPH_VERSION: "v27.0"
  });
  assert.equal(incomplete.find(item => item.id === "instagram")?.configurationStatus, "credentials_missing");
  assert.equal(incomplete.find(item => item.id === "facebook")?.configurationStatus, "credentials_configured_not_connected");

  const statuses = getSocialProviderReadiness({
    ...secureEnvironment,
    SOCIAL_INSTAGRAM_APP_ID: "instagram-public-id",
    SOCIAL_INSTAGRAM_APP_SECRET: "instagram-server-secret",
    SOCIAL_META_APP_ID: "facebook-public-id",
    SOCIAL_META_APP_SECRET: "facebook-server-secret",
    SOCIAL_META_GRAPH_VERSION: "v27.0"
  });
  assert.equal(statuses.find(item => item.id === "instagram")?.configurationStatus, "credentials_configured_not_connected");
  assert.equal(statuses.find(item => item.id === "facebook")?.configurationStatus, "credentials_configured_not_connected");
  assert.equal(statuses.find(item => item.id === "youtube")?.configurationStatus, "credentials_missing");
});

test("provider credentials are not considered ready until server-side OAuth keys are configured", () => {
  const statuses = getSocialProviderReadiness({
    SOCIAL_GOOGLE_CLIENT_ID: "google-id",
    SOCIAL_GOOGLE_CLIENT_SECRET: "google-secret"
  });
  assert.equal(statuses.find(item => item.id === "youtube")?.configurationStatus, "server_setup_incomplete");
});

test("Telegram remains a distinct bot/login setup rather than generic OAuth", () => {
  const telegram = getSocialProviderReadiness({ SOCIAL_TELEGRAM_BOT_TOKEN: "server-secret" }).find(item => item.id === "telegram");
  assert.equal(telegram?.authMode, "telegram_bot_or_login");
  assert.equal(telegram?.configurationStatus, "bot_credentials_configured_not_connected");
  assert.equal(telegram?.callback, null);
  assert.equal(telegram?.connectionState, "disconnected");
});

test("every platform exposes a developer portal and required server key names", () => {
  const statuses = getSocialProviderReadiness(secureEnvironment);
  assert.ok(statuses.every(item => typeof item.developerPortal === "string" && item.developerPortal.startsWith("https://")));
  assert.ok(statuses.every(item => Array.isArray(item.requiredEnv) && item.requiredEnv.length > 0));
});

test("callback URLs are absolute and use only the trusted application origin", () => {
  const statuses = getSocialProviderReadiness(secureEnvironment);
  assert.equal(
    statuses.find(item => item.id === "youtube")?.callbackUrl,
    "https://app.example.test/api/social/callback/youtube"
  );
  assert.equal(statuses.find(item => item.id === "telegram")?.callbackUrl, null);
});
