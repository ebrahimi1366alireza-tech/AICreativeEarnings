import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const audit = readFileSync("browser-agent/public-browser-audit.py", "utf8");

test("scheduled public browser audit only visits the app root and never triggers opportunity discovery", () => {
  assert.match(audit, /TARGETS\s*=\s*\[\s*"https:\/\/ai-creative-earnings\.vercel\.app\/"\s*,?\s*\]/);
  assert.doesNotMatch(audit, /\/api\/opportunities\/discover/);
  assert.doesNotMatch(audit, /\/api\/assistants\/run/);
  assert.doesNotMatch(audit, /\/api\/verification-handoffs/);
});
