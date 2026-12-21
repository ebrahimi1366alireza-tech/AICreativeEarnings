import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAssistantOwner } from "../lib/assistant-owner.mjs";

test("assistant owner check is case-insensitive and trims the configured email", () => {
  assert.equal(isAssistantOwner({ email: "Owner@Example.com" }, " owner@example.com "), true);
});

test("assistant owner check fails closed for missing, blank, or mismatched identity", () => {
  assert.equal(isAssistantOwner({ email: "owner@example.com" }, ""), false);
  assert.equal(isAssistantOwner({ email: "owner@example.com" }, undefined), false);
  assert.equal(isAssistantOwner({ email: "other@example.com" }, "owner@example.com"), false);
  assert.equal(isAssistantOwner(null, "owner@example.com"), false);
  assert.equal(isAssistantOwner({ email: null }, "owner@example.com"), false);
});

test("all assistant review, delivery, and earnings routes enforce the server-side owner allowlist", () => {
  const routes = [
    "app/api/assistants/jobs/[id]/review/route.ts",
    "app/api/assistants/jobs/[id]/deliverable/route.ts",
    "app/api/assistants/jobs/[id]/delivery/route.ts",
    "app/api/assistants/jobs/[id]/earnings/route.ts"
  ];
  for (const path of routes) {
    const source = readFileSync(path, "utf8");
    assert.match(source, /import \{ isAssistantOwner \} from "@\/lib\/assistant-owner\.mjs"/);
    assert.match(source, /if \(!isAssistantOwner\(user\)\) return NextResponse\.json\([\s\S]*?status: 403/);
  }
  const deliveryRoute = readFileSync(routes[1], "utf8");
  assert.equal((deliveryRoute.match(/if \(!isAssistantOwner\(user\)\)/g) || []).length, 2);
});
