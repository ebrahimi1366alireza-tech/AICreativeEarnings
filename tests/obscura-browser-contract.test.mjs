import test from "node:test";
import assert from "node:assert/strict";
import { validateObscuraBrowserJob, validateObscuraRedirectChain, validatePublicReadOnlyUrl } from "../lib/obscura-browser-contract.mjs";
const validJob = { version: 1, kind: "public_readonly_page", jobId: "123e4567-e89b-42d3-a456-426614174000", ownerId: "123e4567-e89b-42d3-a456-426614174001", consent: true, targetUrl: "https://laborx.com/gigs", operations: ["navigate","snapshot","extract_links"] };

test("accepts HTTPS on an exact allowlisted host", () => assert.equal(validatePublicReadOnlyUrl("https://laborx.com/gigs").ok, true));
test("rejects non-HTTPS, credentials, and nonstandard ports", () => {
  for (const url of ["http://laborx.com","https://user:pass@laborx.com","https://laborx.com:8443"]) assert.equal(validatePublicReadOnlyUrl(url).ok, false);
});
test("rejects private, metadata, lookalike, and unlisted hosts", () => {
  for (const url of ["https://127.0.0.1","https://localhost","https://169.254.169.254/latest/meta-data","https://laborx.com.attacker.example","https://sub.laborx.com","https://example.com"]) assert.equal(validatePublicReadOnlyUrl(url).ok, false, url);
});
test("requires explicit consent and valid owner/job UUIDs", () => {
  assert.equal(validateObscuraBrowserJob({ ...validJob, consent: false }).ok, false);
  assert.equal(validateObscuraBrowserJob({ ...validJob, ownerId: "not-a-uuid" }).ok, false);
  assert.equal(validateObscuraBrowserJob({ ...validJob, jobId: "not-a-uuid" }).ok, false);
});
test("rejects unknown fields and non-read-only operations", () => {
  assert.equal(validateObscuraBrowserJob({ ...validJob, token: "secret" }).ok, false);
  assert.equal(validateObscuraBrowserJob({ ...validJob, operations: ["navigate","click"] }).ok, false);
  assert.equal(validateObscuraBrowserJob({ ...validJob, operations: ["submit_form"] }).ok, false);
});
test("normalizes duplicate operations and strips URL fragments", () => {
  const result = validateObscuraBrowserJob({ ...validJob, targetUrl: "https://laborx.com/gigs#private-state", operations: ["navigate","navigate","snapshot"] });
  assert.equal(result.ok, true);
  assert.equal(result.value.targetUrl, "https://laborx.com/gigs");
  assert.deepEqual(result.value.operations, ["navigate","snapshot"]);
});
test("validates every redirect hop", () => {
  assert.equal(validateObscuraRedirectChain(["https://laborx.com/","https://www.laborx.com/jobs"]).ok, true);
  const blocked = validateObscuraRedirectChain(["https://laborx.com/","http://169.254.169.254/latest/meta-data"]);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "redirect_blocked");
});
test("bounds redirect chain length", () => {
  assert.equal(validateObscuraRedirectChain([]).ok, false);
  assert.equal(validateObscuraRedirectChain(Array(11).fill("https://laborx.com")).ok, false);
});
