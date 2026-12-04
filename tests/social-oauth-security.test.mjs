import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

process.env.SOCIAL_OAUTH_STATE_SECRET = "test-only-state-secret-with-enough-entropy-123456";
process.env.SOCIAL_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");

const {
  createOAuthState,
  verifyOAuthState,
  readVerifiedOAuthState,
  readOAuthStateContext,
  hashOAuthNonce,
  createPkcePair,
  encryptSocialToken,
  decryptSocialToken
} = await import("../lib/social-oauth-security.mjs");

test("OAuth state is bound to provider and user and expires", () => {
  const now = 1_800_000_000_000;
  const state = createOAuthState({ provider: "youtube", userId: "user-1", now });
  assert.equal(verifyOAuthState(state, { provider: "youtube", userId: "user-1", now: now + 1000 }), true);
  assert.equal(verifyOAuthState(state, { provider: "x", userId: "user-1", now: now + 1000 }), false);
  assert.equal(verifyOAuthState(state, { provider: "youtube", userId: "user-2", now: now + 1000 }), false);
  assert.equal(verifyOAuthState(state, { provider: "youtube", userId: "user-1", now: now + 600_001 }), false);
  assert.equal(verifyOAuthState(`${state}x`, { provider: "youtube", userId: "user-1", now }), false);
});

test("PKCE uses S256 and a high-entropy verifier", () => {
  const pair = createPkcePair();
  assert.equal(pair.method, "S256");
  assert.equal(pair.challenge, createHash("sha256").update(pair.verifier).digest("base64url"));
  assert.ok(pair.verifier.length >= 43);
});

test("social tokens are encrypted and bound to user and provider", () => {
  const envelope = encryptSocialToken("secret-access-token", { userId: "user-1", provider: "youtube" });
  assert.equal(JSON.stringify(envelope).includes("secret-access-token"), false);
  assert.equal(decryptSocialToken(envelope, { userId: "user-1", provider: "youtube" }), "secret-access-token");
  assert.throws(() => decryptSocialToken(envelope, { userId: "user-2", provider: "youtube" }));
  assert.throws(() => decryptSocialToken(envelope, { userId: "user-1", provider: "x" }));
});

test("token encryption fails closed when key is malformed", () => {
  const previous = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;
  process.env.SOCIAL_TOKEN_ENCRYPTION_KEY = "not-a-valid-key";
  assert.throws(() => encryptSocialToken("token", { userId: "u", provider: "reddit" }));
  process.env.SOCIAL_TOKEN_ENCRYPTION_KEY = previous;
});

test("verified OAuth state exposes a nonce suitable for one-time database consumption", () => {
  const now = 1_800_000_000_000;
  const state = createOAuthState({ provider: "youtube", userId: "user-1", now });
  const verified = readVerifiedOAuthState(state, { provider: "youtube", userId: "user-1", now: now + 1 });
  assert.ok(verified?.nonce);
  assert.equal(hashOAuthNonce(verified.nonce).length, 64);
  assert.equal(readVerifiedOAuthState(state, { provider: "youtube", userId: "user-2", now }), null);
});

test("callback can recover only a signed and unexpired user-bound state context", () => {
  const now = 1_800_000_000_000;
  const state = createOAuthState({ provider: "reddit", userId: "user-9", now });
  assert.deepEqual(
    readOAuthStateContext(state, { provider: "reddit", now: now + 100 }),
    { userId: "user-9", nonce: readVerifiedOAuthState(state, { provider: "reddit", userId: "user-9", now }).nonce, issuedAt: now }
  );
  assert.equal(readOAuthStateContext(state, { provider: "youtube", now }), null);
  assert.equal(readOAuthStateContext(state, { provider: "reddit", now: now + 600_001 }), null);
});
