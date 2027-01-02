import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/browser/session/disconnect/route.ts", import.meta.url), "utf8");

test("browser disconnect authenticates the owner and revokes only the requested provider account", () => {
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /relay\.revokeSession\(\{ ownerId: owner\.id, provider: value\.provider, accountId: value\.accountId \}\)/);
  assert.match(route, /Object\.keys\(value\)\.sort\(\)\.join\(","\) !== "accountId,provider"/);
});

test("browser disconnect is same-origin, no-store, and clears HttpOnly session cookies after success", () => {
  assert.match(route, /request\.headers\.get\("origin"\) !== request\.nextUrl\.origin/);
  assert.match(route, /Cache-Control.*no-store/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /sameSite: "strict"/);
  assert.match(route, /clearSessionCookies\(NextResponse\.json\(\{ revoked: true \}/);
});
