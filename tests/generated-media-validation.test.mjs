import test from "node:test";
import assert from "node:assert/strict";
import { hasValidGeneratedImageSignature } from "../supabase/functions/assistant-jobs-worker/generated-media-validation.mjs";

test("generated image MIME must match its binary signature", () => {
  const png = Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,0,0,0,0,0]);
  const jpeg = Uint8Array.from([0xff,0xd8,0xff,0xe0,0,0,0,0,0,0,0,0,0,0,0,0]);
  const webp = Uint8Array.from([0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50,0,0,0,0]);

  assert.equal(hasValidGeneratedImageSignature("image/png", png), true);
  assert.equal(hasValidGeneratedImageSignature("image/jpeg", jpeg), true);
  assert.equal(hasValidGeneratedImageSignature("image/webp", webp), true);
  assert.equal(hasValidGeneratedImageSignature("image/png", jpeg), false);
  assert.equal(hasValidGeneratedImageSignature("image/jpeg", webp), false);
  assert.equal(hasValidGeneratedImageSignature("image/svg+xml", png), false);
  assert.equal(hasValidGeneratedImageSignature("image/png", png.subarray(0, 7)), false);
  assert.equal(hasValidGeneratedImageSignature("image/png", "not bytes"), false);
});
