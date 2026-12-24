import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([k,v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
function sign(value, secret) { return createHmac("sha256", secret).update(canonical(value)).digest("hex"); }

test("canonical JSON is stable across object key order and preserves unicode", () => {
  assert.equal(canonical({ z: 1, fa: "سلام", a: { y: 2, x: 1 } }), canonical({ a: { x: 1, y: 2 }, fa: "سلام", z: 1 }));
});
test("Didit V2 HMAC verifies and rejects tampering", () => {
  const payload = { event_id: "id", status: "Approved", decision: { name: "علی" } };
  const signature = sign(payload, "test-secret");
  const expected = Buffer.from(sign(payload, "test-secret"), "hex");
  const supplied = Buffer.from(signature, "hex");
  assert.equal(expected.length === supplied.length && timingSafeEqual(expected, supplied), true);
  const altered = Buffer.from(sign({ ...payload, status: "Declined" }, "test-secret"), "hex");
  assert.equal(timingSafeEqual(expected, altered), false);
});
