import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { isValidCreativeEncryptionKey } from "../lib/creative-engine/worker-config.mjs";

test("worker accepts exactly 32-byte hex and base64 encryption keys", () => {
  const bytes = randomBytes(32);
  assert.equal(isValidCreativeEncryptionKey(bytes.toString("hex")), true);
  assert.equal(isValidCreativeEncryptionKey(bytes.toString("base64")), true);
  assert.equal(isValidCreativeEncryptionKey(bytes.toString("base64").replace(/=+$/, "")), true);
});

test("worker rejects missing, malformed, and wrong-length encryption keys", () => {
  for (const value of [undefined, null, "", "not-a-key", "ab".repeat(31), "ab".repeat(33), "YQ=="]) {
    assert.equal(isValidCreativeEncryptionKey(value), false);
  }
});
