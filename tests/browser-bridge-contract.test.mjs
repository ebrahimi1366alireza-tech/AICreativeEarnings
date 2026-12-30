import test from "node:test";
import assert from "node:assert/strict";
import { normalizePublicHttpsUrl, validateBrowserCommand } from "../supabase/functions/assistant-jobs-worker/browser-bridge-contract.mjs";

const now = Date.parse("2026-12-31T09:00:00.000Z");
const valid = {
  commandId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  ownerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  createdAt: "2026-12-31T08:59:00.000Z",
  expiresAt: "2026-12-31T09:01:00.000Z",
  action: "read_visible_text",
  payload: { url: "https://example.org/public/page#fragment" }
};

test("accepts a bounded read-only public HTTPS command and strips fragments", () => {
  const result = validateBrowserCommand(valid, { now });
  assert.equal(result.ok, true);
  assert.equal(result.command.payload.url, "https://example.org/public/page");
});

test("rejects HTTP, credentials, nonstandard ports, IP literals, and local hostnames", () => {
  for (const url of [
    "http://example.org",
    "https://user:pass@example.org",
    "https://example.org:8443",
    "https://127.0.0.1",
    "https://[::1]",
    "https://localhost",
    "https://printer.local",
    "https://metadata.internal"
  ]) assert.equal(normalizePublicHttpsUrl(url), null, url);
});

test("rejects unknown actions and extra fields instead of accepting arbitrary browser instructions", () => {
  assert.equal(validateBrowserCommand({ ...valid, action: "evaluate_javascript" }, { now }).reason, "unsupported_action");
  assert.equal(validateBrowserCommand({ ...valid, shell: "id" }, { now }).reason, "unexpected_command_field");
  assert.equal(validateBrowserCommand({ ...valid, payload: { ...valid.payload, script: "alert(1)" } }, { now }).reason, "unexpected_payload_field");
});

test("rejects expired, future-dated, and excessively long command leases", () => {
  assert.equal(validateBrowserCommand({ ...valid, expiresAt: "2026-12-31T08:59:30.000Z" }, { now }).reason, "invalid_or_expired_command_window");
  assert.equal(validateBrowserCommand({ ...valid, createdAt: "2026-12-31T09:01:00.000Z" }, { now }).reason, "invalid_or_expired_command_window");
  assert.equal(validateBrowserCommand({ ...valid, expiresAt: "2026-12-31T09:10:00.000Z" }, { now }).reason, "invalid_or_expired_command_window");
});

test("rejects malformed identity and payloads", () => {
  assert.equal(validateBrowserCommand({ ...valid, ownerId: "not-a-uuid" }, { now }).reason, "invalid_command_identity");
  assert.equal(validateBrowserCommand({ ...valid, payload: [] }, { now }).reason, "invalid_payload");
});
