import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const helper = read("../lib/supabase-auth.ts");
const recover = read("../app/api/auth/email/recover/route.ts");
const exchange = read("../app/api/auth/recovery/session/route.ts");
const update = read("../app/api/auth/email/password/route.ts");
const signup = read("../app/api/auth/email/signup/route.ts");
const component = read("../app/components/account-connections.tsx");

test("password reset requests avoid account enumeration", () => {
  assert.match(recover, /supabaseAuthRequest\\("recover", \\{ email \\}\\)/);
  assert.match(recover, /اگر حسابی با این ایمیل وجود داشته باشد/);
  assert.match(recover, /Keep the response identical whether the account exists or not/);
  assert.doesNotMatch(recover, /getSupabaseUser|admin\\.getUserByEmail/i);
});

test("recovery tokens are validated server-side and moved into HttpOnly session cookies", () => {
  assert.match(exchange, /body\\?\\.type !== "recovery"/);
  assert.match(exchange, /getSupabaseUser\\(body\\.accessToken\\)/);
  assert.match(exchange, /supabaseAuthRequest\\("token\\?grant_type=refresh_token"/);
  assert.match(exchange, /rotated\\.data\\?\\.user\\?\\.id !== user\\.id/);
  assert.match(exchange, /setSupabaseSessionCookies\\(response, rotated\\.data/);
  assert.match(helper, /httpOnly: true/);
  assert.match(component, /window\\.history\\.replaceState/);
  assert.match(component, /access_token/);
  assert.match(component, /refresh_token/);
});

test("password updates require a valid session and enforce a strong minimum length", () => {
  assert.match(update, /creativeops_supabase_access/);
  assert.match(update, /getSupabaseUser\\(accessToken\\)/);
  assert.match(update, /password\\.length < 12/);
  assert.match(update, /supabaseAuthRequest\\("user", \\{ password \\}, accessToken, "PUT"\\)/);
  assert.match(helper, /method\\?: "GET" \\| "POST" \\| "PUT"/);
});

test("new account creation enforces the same 12-128 character password policy on the server and client", () => {
  assert.match(signup, /password\\.length < 12/);
  assert.match(signup, /password\\.length > 128/);
  assert.match(component, /رمز عبور باید بین ۱۲ تا ۱۲۸ نویسه باشد/);
  assert.match(component, /minLength=\\{mode === "signup" \\? 12 : 1\\}/);
});

test("account UI offers reset email and a recovery-only password form", () => {
  assert.match(component, /فراموشی رمز عبور/);
  assert.match(component, /recoveryMode/);
  assert.match(component, /submitNewPassword/);
  assert.match(component, /حداقل ۱۲ نویسه/);
});

test("auth recovery files map to focused regression tests before catch-alls", () => {
  const mapping = JSON.parse(read("../test-map.json"));
  const cases = [
    "lib/supabase-auth.ts",
    "app/api/auth/email/recover/route.ts",
    "app/api/auth/recovery/session/route.ts",
    "app/api/auth/email/password/route.ts",
    "app/api/auth/email/signup/route.ts",
    "app/components/account-connections.tsx",
    "tests/auth-password-recovery.test.mjs"
  ];
  for (const path of cases) {
    const rule = mapping.rules.find(item => new RegExp(item.pattern).test(path));
    assert.ok(rule, `No test mapping for ${path}`);
    assert.ok(rule.tests.includes("tests/auth-password-recovery.test.mjs"), `Missing auth regression test for ${path}`);
  }
});
