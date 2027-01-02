import test from "node:test";
import assert from "node:assert/strict";
import { parsePublicBrowserTaskInput } from "../scripts/github-actions-public-browser-task.mjs";

test("accepts an exact allowlisted public HTTPS host", () => {
  assert.deepEqual(parsePublicBrowserTaskInput({
    urlValue: "https://example.org/about",
    allowedHostsValue: "example.org,cdn.example.org"
  }), {
    url: "https://example.org/about",
    allowedHosts: ["example.org", "cdn.example.org"]
  });
});

test("rejects non-HTTPS, credentials, nonstandard ports, query strings, and fragments", () => {
  for (const urlValue of [
    "http://example.org/",
    "https://user:pass@example.org/",
    "https://example.org:8443/",
    "https://example.org/?token=secret",
    "https://example.org/#private"
  ]) {
    assert.throws(() => parsePublicBrowserTaskInput({
      urlValue, allowedHostsValue: "example.org"
    }));
  }
});

test("requires the exact target hostname in the allowlist", () => {
  assert.throws(() => parsePublicBrowserTaskInput({
    urlValue: "https://www.example.org/",
    allowedHostsValue: "example.org"
  }), /must be included/);
});

test("rejects wildcards, IP literals, localhost, and malformed hostnames", () => {
  for (const allowedHostsValue of [
    "*.example.org", "127.0.0.1", "localhost", "example..org", "example.org,"
  ]) {
    assert.throws(() => parsePublicBrowserTaskInput({
      urlValue: "https://example.org/",
      allowedHostsValue
    }));
  }
});

test("deduplicates exact allowlisted hosts", () => {
  const parsed = parsePublicBrowserTaskInput({
    urlValue: "https://example.org/",
    allowedHostsValue: "EXAMPLE.org,example.org"
  });
  assert.deepEqual(parsed.allowedHosts, ["example.org"]);
});
