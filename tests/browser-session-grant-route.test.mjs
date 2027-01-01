import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/browser/session/grants/route.ts", import.meta.url), "utf8");

test("browser session grant route authenticates Supabase owner before relay access", () => {
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /ownerId: owner\.id/);
  assert.ok(route.indexOf("authenticatedOwner(request)") < route.indexOf("relay.createGrant"));
});

test("browser session grant route enforces same-origin requests and a narrow provider allowlist", () => {
  assert.match(route, /origin === request\.nextUrl\.origin/);
  assert.match(route, /fetchSite !== "cross-site"/);
  assert.match(route, /new Set\(\["instagram"\]\)/);
});

test("browser session grant route never accepts client-supplied owner IDs or GET token transport", () => {
  assert.match(route, /Object\.keys\(body\)\.some\(key => !\["provider", "accountId"\]/);
  assert.match(route, /export async function DELETE/);
  assert.doesNotMatch(route, /export async function GET/);
  assert.match(route, /Referrer-Policy.*no-referrer/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /sameSite: "strict"/);
  assert.doesNotMatch(route, /grant: result\.grant/);
  assert.match(route, /Cache-Control.*no-store/);
});

test("browser session grant route has separate owner-bound revoke operation", () => {
  assert.match(route, /relay\.revokeGrant\(\{ ownerId: owner\.id, token \}\)/);
  assert.match(route, /request\.cookies\.get\(GRANT_COOKIE\)/);
});
