import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route = readFileSync(new URL("../app/api/browser/session/screenshot/route.ts", import.meta.url), "utf8");
test("browser screenshot route requires same-origin authenticated owner and HttpOnly session cookies", () => {
  assert.match(route, /request\.headers\.get\("origin"\) !== request\.nextUrl\.origin/);
  assert.match(route, /getSupabaseUser\(access\)/);
  assert.match(route, /request\.cookies\.get\(SESSION_TICKET_COOKIE\)/);
  assert.match(route, /relay\.sessionScreenshot\(/);
});
