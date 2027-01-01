import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/browser/session/claim/route.ts", import.meta.url), "utf8");

test("browser session claim authenticates the current owner and claims only the HttpOnly grant cookie", () => {
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /request\.cookies\.get\(GRANT_COOKIE\)/);
  assert.match(route, /relay\.claimGrant\(\{ ownerId: owner\.id, token \}\)/);
  assert.doesNotMatch(route, /request\.json\(\)|searchParams|get\("token"\)/);
});

test("browser session claim is same-origin and clears a consumed grant cookie", () => {
  assert.match(route, /request\.headers\.get\("origin"\) === request\.nextUrl\.origin/);
  assert.match(route, /sameSite: "strict"/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /clearGrantCookie\(response\)/);
  assert.match(route, /Cache-Control.*no-store/);
});

test("browser session claim returns scope metadata but never returns the bearer token", () => {
  assert.match(route, /provider: result\.grant\.provider/);
  assert.match(route, /accountId: result\.grant\.accountId/);
  assert.doesNotMatch(route, /token:\s*token/);
});
