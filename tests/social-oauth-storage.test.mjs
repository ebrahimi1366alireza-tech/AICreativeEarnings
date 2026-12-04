import test from "node:test";
import assert from "node:assert/strict";

test("social OAuth storage fails closed without service-role configuration", async () => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const storage = await import("../lib/social-oauth-storage.mjs");
  await assert.rejects(
    storage.createOAuthAttempt({ userId: "user-1", provider: "youtube", nonce: "n".repeat(32) }),
    /Server-side Supabase service configuration is missing/
  );
  process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
});

test("social OAuth storage rejects unknown providers and malformed identities", async () => {
  const storage = await import("../lib/social-oauth-storage.mjs");
  await assert.rejects(
    storage.consumeOAuthAttempt({ provider: "unknown", nonceHash: "0".repeat(64) }),
    /Invalid OAuth attempt lookup/
  );
  await assert.rejects(
    storage.saveSocialConnection({ userId: "user-1", provider: "youtube", providerAccountId: "", accessTokenEncrypted: { algorithm: "aes-256-gcm" } }),
    /Invalid social connection record/
  );
});
