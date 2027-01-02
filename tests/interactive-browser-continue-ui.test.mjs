import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync(new URL("../app/browser/continue/interactive-browser-continue.tsx", import.meta.url), "utf8");
const entry = readFileSync(new URL("../app/components/social-account-connections.tsx", import.meta.url), "utf8");

test("manual browser page starts the owner-bound session and routes user input through same-origin APIs", () => {
  assert.match(ui, /\/api\/browser\/session\/claim/);
  assert.match(ui, /\/api\/browser\/session\/grants/);
  assert.match(ui, /\/api\/browser\/session\/input/);
  assert.match(ui, /\/api\/browser\/session\/screenshot/);
  assert.match(ui, /\/api\/browser\/session\/finish/);
  assert.match(ui, /onClick=\{clickScreenshot\}/);
  assert.ok(ui.indexOf("/api/browser/session/screenshot") < ui.indexOf("/api/browser/session/claim"));
  assert.match(ui, /onWheel=\{wheelScreenshot\}/);
});

test("manual browser UI masks typed credentials by default and does not persist them in browser storage", () => {
  assert.match(ui, /type=\{showText \? "text" : "password"\}/);
  assert.doesNotMatch(ui, /localStorage|sessionStorage|document\.cookie/);
  assert.match(ui, /setText\(""\)/);
});

test("social account panel provides a dedicated Instagram browser onboarding entry", () => {
  assert.match(entry, /openInstagramBrowser/);
  assert.match(entry, /\/api\/browser\/session\/grants/);
  assert.match(entry, /\/browser\/continue/);
});


test("manual browser session expiry countdown refreshes once per second and cleans up its timer", () => {
  assert.match(ui, /setInterval\(\(\) => setClockNow\(Date\.now\(\)\), 1000\)/);
  assert.match(ui, /clearInterval\(timer\)/);
  assert.match(ui, /expiresAt - clockNow/);
});


test("reconnecting to an active browser session restores its expiry timestamp", () => {
  assert.match(ui, /setExpiresAt\(existing\.expiresAt \|\| null\)/);
});


test("social account panel lets the owner revoke the saved Instagram browser session", () => {
  assert.match(entry, /revokeInstagramBrowserSession/);
  assert.match(entry, /\/api\/browser\/session\/disconnect/);
  assert.match(entry, /لغو نشست ذخیره‌شده اینستاگرام/);
});
