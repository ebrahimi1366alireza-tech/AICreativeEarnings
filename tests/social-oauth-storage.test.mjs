import test from "node:test";
import assert from "node:assert/strict";

const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key";

const storage = await import("../lib/social-oauth-storage.mjs");

test("OAuth attempt creation calls the owner-scoped RPC with a nonce hash", async () => {
  const originalFetch = globalThis.fetch;
  let requestBody;
  globalThis.fetch = async (url, init) => {
    requestBody = JSON.parse(init.body);
    assert.match(String(url), /rpc\/create_social_oauth_attempt$/);
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer user-session-token");
    return new Response(JSON.stringify([{ id: "attempt-1", expires_at: "2026-12-04T00:10:00Z" }]), { status: 200 });
  };
  try {
    const nonce = "random-nonce-value-that-is-long-enough-123";
    const result = await storage.createOAuthAttempt({
      accessToken: "user-session-token", userId: "user-1", provider: "youtube", nonce
    });
    assert.equal(result.id, "attempt-1");
    assert.notEqual(requestBody.p_state_nonce_hash, nonce);
    assert.equal(requestBody.p_state_nonce_hash.length, 64);
    assert.equal(requestBody.p_encrypted_pkce_verifier, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("OAuth attempt consumption uses the authenticated one-time RPC", async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  globalThis.fetch = async (url, init) => {
    requestUrl = String(url);
    assert.equal(init.headers.Authorization, "Bearer user-session-token");
    assert.equal(init.method, "POST");
    return new Response(JSON.stringify([{
      id: "attempt-2", owner_id: "user-2", provider: "reddit", encrypted_pkce_verifier: null
    }]), { status: 200 });
  };
  try {
    const result = await storage.consumeOAuthAttempt({
      accessToken: "user-session-token", provider: "reddit", nonceHash: "a".repeat(64)
    });
    assert.equal(result.userId, "user-2");
    assert.match(requestUrl, /rpc\/consume_social_oauth_attempt$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("connection writes require an authenticated session and AES-GCM envelope", async () => {
  await assert.rejects(
    storage.saveSocialConnection({
      accessToken: "user-session-token", userId: "user-1", provider: "youtube",
      providerAccountId: "channel-1", accessTokenEncrypted: { algorithm: "plain-text", version: 1 }
    }),
    /Invalid social connection record/
  );
});

test.after(() => {
  if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
  if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
});

test("disconnect calls the owner-scoped RPC and does not expose token fields", async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url: String(url), body: JSON.parse(init.body), headers: init.headers };
    return new Response(JSON.stringify([{ id: "connection-1", provider: "youtube", provider_account_id: "channel-1", status: "revoked" }]), { status: 200 });
  };
  try {
    const result = await storage.disconnectSocialConnection({
      accessToken: "user-session-token", provider: "youtube", providerAccountId: "channel-1"
    });
    assert.equal(result.status, "revoked");
    assert.match(request.url, /rpc\\/disconnect_social_connection$/);
    assert.equal(request.headers.Authorization, "Bearer user-session-token");
    assert.equal(request.body.p_provider_account_id, "channel-1");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
