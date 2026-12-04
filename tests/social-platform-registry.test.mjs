import test from "node:test";
import assert from "node:assert/strict";
import { SOCIAL_PLATFORM_REGISTRY, getSocialProviderReadiness } from "../lib/social-platform-registry.mjs";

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

test("Meta app credentials configure both Instagram and Facebook without claiming connection", () => {
  const statuses = getSocialProviderReadiness({ SOCIAL_META_APP_ID: "public-id", SOCIAL_META_APP_SECRET: "server-secret" });
  assert.equal(statuses.find(item => item.id === "instagram")?.configurationStatus, "credentials_configured_not_connected");
  assert.equal(statuses.find(item => item.id === "facebook")?.configurationStatus, "credentials_configured_not_connected");
  assert.equal(statuses.find(item => item.id === "youtube")?.configurationStatus, "credentials_missing");
});

test("Telegram remains a distinct bot/login setup rather than generic OAuth", () => {
  const telegram = getSocialProviderReadiness({ SOCIAL_TELEGRAM_BOT_TOKEN: "server-secret" }).find(item => item.id === "telegram");
  assert.equal(telegram?.authMode, "telegram_bot_or_login");
  assert.equal(telegram?.configurationStatus, "bot_credentials_configured_not_connected");
  assert.equal(telegram?.callback, null);
  assert.equal(telegram?.connectionState, "disconnected");
});
