import test from "node:test";
import assert from "node:assert/strict";

const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

const storage = await import("../lib/social-oauth-storage.mjs");

test("OAuth attempt creation hashes nonce and persists only encrypted verifier", async () => {
  const originalFetch = globalThis.fetch;
  let requestBody;
  globalThis.fetch = async (url, init) => {
    requestBody = JSON.parse(init.body);
    assert.match(String(url), /social_oauth_attempts/);
    assert.equal(init.method, "POST");
    return new Response(JSON.stringify([{ id: "attempt-1", expires_at: "2026-12-04T00:10:00Z" }]), { status: 201 });
  };
  try {
    const nonce = "random-nonce-value-that-is-long-enough-123";
    const result = await storage.createOAuthAttempt({ userId: "user-1", provider: "youtube", nonce });
    assert.equal(result.id, "attempt-1");
    assert.notEqual(requestBody[0].state_nonce_hash, nonce);
    assert.equal(requestBody[0].state_nonce_hash.length, 64);
    assert.equal(requestBody[0].encrypted_pkce_verifier, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("OAuth attempt consumption is a single-use conditional update", async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  globalThis.fetch = async (url, init) => {
    requestUrl = String(url);
    assert.equal(init.method, "PATCH");
    return new Response(JSON.stringify([{
      id: "attempt-2", owner_id: "user-2", provider: "reddit", encrypted_pkce_verifier: null
    }]), { status: 200 });
  };
  try {
    const result = await storage.consumeOAuthAttempt({ provider: "reddit", nonceHash: "a".repeat(64) });
    assert.equal(result.userId, "user-2");
    assert.match(requestUrl, /consumed_at=is.null/);
    assert.match(requestUrl, /expires_at=gt/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("connection writes require a stable provider account and encrypted token envelope", async () => {
  await assert.rejects(
    storage.saveSocialConnection({
      userId: "user-1", provider: "youtube", providerAccountId: "channel-1",
      accessTokenEncrypted: { algorithm: "plain-text" }
    }),
    /Invalid social connection record/
  );
});

test.after(() => {
  if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
  if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
});
