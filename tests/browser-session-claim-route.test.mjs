import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/browser/session/claim/route.ts", import.meta.url), "utf8");

test("browser session start authenticates the owner and consumes only the HttpOnly grant cookie", () => {
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /request\.cookies\.get\(GRANT_COOKIE\)/);
  assert.match(route, /relay\.startSession\(\{ ownerId: owner\.id, token \}\)/);
  assert.doesNotMatch(route, /request\.json\(\)|searchParams|get\("token"\)/);
});

test("browser session start is same-origin and stores session credentials only in HttpOnly cookies", () => {
  assert.match(route, /request\.headers\.get\("origin"\) === request\.nextUrl\.origin/);
  assert.match(route, /sameSite: "strict"/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /SESSION_ID_COOKIE/);
  assert.match(route, /SESSION_TICKET_COOKIE/);
  assert.match(route, /clearGrantCookie\(response\)/);
  assert.match(route, /Cache-Control.*no-store/);
});

test("browser session start returns screenshot metadata but never exposes the session ticket", () => {
  assert.match(route, /provider: session\.provider/);
  assert.match(route, /resumed: session\.resumed === true/);
  assert.match(route, /screenshot: session\.screenshot/);
  assert.match(route, /response\.cookies\.set\(SESSION_TICKET_COOKIE, session\.ticket/);
  assert.doesNotMatch(route, /ticket:\s*session\.ticket/);
});
