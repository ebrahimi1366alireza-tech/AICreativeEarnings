import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route = readFileSync(new URL("../app/api/browser/session/input/route.ts", import.meta.url), "utf8");
test("browser input authenticates owner and reads session credentials only from HttpOnly cookies", () => {
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /request\.cookies\.get\(SESSION_ID_COOKIE\)/);
  assert.match(route, /request\.cookies\.get\(SESSION_TICKET_COOKIE\)/);
  assert.match(route, /relay\.sessionInput\(/);
  assert.doesNotMatch(route, /body\.ownerId|body\.sessionId|body\.ticket/);
});
test("browser input limits request size and action surface", () => {
  assert.match(route, /total > 4096/);
  assert.match(route, /new Set\(\["click", "type", "key", "scroll", "navigate"\]\)/);
  assert.match(route, /Object\.keys\(body\)\.some/);
  assert.match(route, /Cache-Control.*no-store/);
});

test("expired browser input sessions return 410 and clear both HttpOnly session cookies", () => {
  assert.match(route, /browser_relay_session_unauthorized/);
  assert.match(route, /status: expired \? 410 : 503/);
  assert.match(route, /clearSessionCookies\(response\)/);
  assert.match(route, /maxAge: 0/);
});
