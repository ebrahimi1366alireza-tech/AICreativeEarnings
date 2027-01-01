import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route = readFileSync(new URL("../app/api/browser/session/finish/route.ts", import.meta.url), "utf8");
test("browser finish saves the encrypted profile before clearing owner-bound session cookies", () => {
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /relay\.finishSession\(/);
  assert.match(route, /clearSessionCookies\(NextResponse\.json\(\{ saved: true \}/);
  assert.match(route, /path: "\/api\/browser\/session"/);
  assert.match(route, /httpOnly: true/);
});
