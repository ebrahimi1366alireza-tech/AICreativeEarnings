import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const logout = read("../app/api/auth/logout/route.ts");
const auth = read("../lib/supabase-auth.ts");
const status = read("../app/api/auth/status/route.ts");
const sync = read("../app/api/workspace/sync/route.ts");

test("logout revokes the active Supabase session before clearing local cookies", () => {
  assert.match(logout, /supabaseAuthRequest\("logout", \{\}, access\)/);
  assert.match(logout, /clearSupabaseSessionCookies\(response\)/);
  assert.match(logout, /Cache-Control.*private, no-store/);
});

test("logout can rotate an expired access token before revocation", () => {
  assert.match(logout, /token\?grant_type=refresh_token/);
  assert.match(logout, /supabaseAuthRequest\("logout", \{\}, renewedAccess\)/);
  assert.match(logout, /sessionRevoked/);
});

test("Supabase access and refresh cookies are HttpOnly and same-site lax", () => {
  assert.match(auth, /creativeops_supabase_access[\s\S]*?httpOnly: true[\s\S]*?sameSite: "lax"/);
  assert.match(auth, /creativeops_supabase_refresh[\s\S]*?httpOnly: true[\s\S]*?sameSite: "lax"/);
});

test("auth status refreshes expired sessions and stores the rotated tokens", () => {
  assert.match(status, /token\?grant_type=refresh_token/);
  assert.match(status, /setSupabaseSessionCookies\(response, session\)/);
  assert.match(status, /Cache-Control.*no-store/);
});

test("workspace sync scopes database reads and writes to the verified auth user", () => {
  assert.match(sync, /supabaseAuthRequest\("user", undefined, access\)/);
  assert.match(sync, /owner_id=eq\.\$\{encodeURIComponent\(user\.id\)\}/);
  assert.match(sync, /owner_id: user\.id/);
  assert.match(sync, /status: 401/);
});
