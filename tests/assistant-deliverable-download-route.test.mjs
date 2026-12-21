import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/assistants/jobs/[id]/deliverable/route.ts", import.meta.url), "utf8");
const resolver = readFileSync(new URL("../lib/assistant-deliverable.mjs", import.meta.url), "utf8");

test("text download endpoint resolves only the current owner-scoped private artifact", () => {
  assert.ok(route.includes("resolveOwnedDeliverable("));
  assert.ok(route.includes("ownerId: user.id"));
  assert.ok(route.includes('["text", "production_plan", "browser_report"].includes(resolved.kind)'));
  assert.ok(resolver.includes('job.result.modelExecution?.browserConsentGranted === true'));
  assert.ok(resolver.includes('job.result.execution.browser?.readOnly === true'));
  assert.ok(route.includes("resolved.output?.content"));
  assert.ok(resolver.includes('job.status !== "review_required"'));
  assert.ok(resolver.includes("job.result?.ok !== true"));
  assert.ok(resolver.includes("storedInProjectAssets !== true"));
  assert.ok(!route.includes("extractGeneratedTextDeliverable"));
  assert.ok(!route.includes("let deliverableContent = deliverable.content"));
});

test("download response stays private and does not claim external delivery", () => {
  assert.ok(route.includes('"Cache-Control": "private, no-store"'));
  assert.ok(route.includes('"- تحویل خارجی: انجام نشده"'));
  assert.ok(route.includes('"X-Content-Type-Options": "nosniff"'));
});
