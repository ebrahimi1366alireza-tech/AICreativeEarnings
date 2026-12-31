import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedResponseBytes } from "../lib/creative-engine/bounded-response.mjs";

test("bounded response reader accepts content within the streaming byte limit", async () => {
  const response = new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
  const result = await readBoundedResponseBytes(response, 4);
  assert.equal(result.ok, true);
  assert.deepEqual([...result.bytes], [1, 2, 3, 4]);
});

test("bounded response reader cancels an oversized stream without content-length", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(6));
      controller.enqueue(new Uint8Array(5));
    },
    cancel() { cancelled = true; }
  });
  const result = await readBoundedResponseBytes(new Response(body, { status: 200 }), 10);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "response_too_large");
  assert.equal(cancelled, true);
});

test("bounded response reader rejects invalid limits and unavailable bodies", async () => {
  const response = new Response("body", { status: 200 });
  assert.equal((await readBoundedResponseBytes(response, 0)).reason, "invalid_byte_limit");
  assert.equal((await readBoundedResponseBytes(new Response(null, { status: 200 }), 10)).reason, "invalid_response_body");
});

test("bounded JSON reader parses valid JSON and rejects malformed JSON", async () => {
  const { readBoundedResponseJson } = await import("../lib/creative-engine/bounded-response.mjs");
  const valid = await readBoundedResponseJson(new Response('{"ok":true}', { status: 200 }), 32);
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.data, { ok: true });
  const invalid = await readBoundedResponseJson(new Response("{broken", { status: 200 }), 32);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "invalid_json");
});

test("bounded JSON reader rejects oversized bodies before parsing", async () => {
  const { readBoundedResponseJson } = await import("../lib/creative-engine/bounded-response.mjs");
  const result = await readBoundedResponseJson(new Response("123456789", { status: 200 }), 8);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "response_too_large");
});
