import test from "node:test";
import assert from "node:assert/strict";
import { buildCreativeProductionPlan } from "../lib/creative-producer.mjs";
import { buildCreativeProductionPlan as buildWorkerProductionPlan } from "../supabase/functions/assistant-jobs-worker/creative-producer.mjs";

const completeBrief = {
  contentType: "video",
  platform: "YouTube",
  product: "coffee",
  audience: "local customers",
  message: "Introduce the new coffee blend",
  rights: "owned",
  budget: "0"
};

test("builds a complete production plan without running generation tools", () => {
  const plan = buildCreativeProductionPlan(completeBrief);
  assert.equal(plan.ready, true);
  assert.equal(plan.budgetApprovalRequired, false);
  assert.ok(plan.stages.length >= 5);
  assert.ok(plan.quality.some(item => item.includes("مجوز")));
  assert.equal(plan.planOnly, true);
  assert.equal(plan.generationPerformed, false);
  assert.equal(plan.modelCallPerformed, false);
  assert.equal(plan.humanApprovalRequired, true);
});

test("unknown rights remain blocked by a clear commercial-use warning", () => {
  const plan = buildCreativeProductionPlan({ ...completeBrief, contentType: "image", rights: "unknown" });
  assert.equal(plan.ready, true);
  assert.equal(plan.rights, "unknown");
  assert.match(plan.rightsWarning, /نامشخص/);
});

test("client-supplied assets still require documented permission review", () => {
  const plan = buildCreativeProductionPlan({ ...completeBrief, rights: "client_supplied" });
  assert.match(plan.rightsWarning, /مجوز/);
});

test("missing required brief fields are reported without throwing", () => {
  const plan = buildCreativeProductionPlan({ contentType: "audio", platform: "", product: "podcast", audience: "", message: "" });
  assert.equal(plan.ready, false);
  assert.deepEqual(plan.missing.sort(), ["audience", "message", "platform"]);
});

test("unsupported content types are rejected as incomplete briefs", () => {
  const plan = buildCreativeProductionPlan({ ...completeBrief, contentType: "survey" });
  assert.equal(plan.ready, false);
  assert.ok(plan.missing.includes("contentType"));
  assert.equal(plan.contentType, "unknown");
});

test("nonzero budgets require explicit approval", () => {
  const plan = buildCreativeProductionPlan({ ...completeBrief, budget: "5 USD" });
  assert.equal(plan.budgetApprovalRequired, true);
  assert.match(plan.budgetWarning, /تأیید/);
});

test("an explicitly blank budget is not silently treated as zero", () => {
  const plan = buildCreativeProductionPlan({ ...completeBrief, budget: "   " });
  assert.equal(plan.budget, "");
  assert.equal(plan.budgetApprovalRequired, true);
  assert.match(plan.budgetWarning, /خالی/);
});

test("an omitted budget keeps the zero-cost default", () => {
  const { budget, ...brief } = completeBrief;
  const plan = buildCreativeProductionPlan(brief);
  assert.equal(plan.budget, "0");
  assert.equal(plan.budgetApprovalRequired, false);
});

test("worker and app production planners remain byte-for-byte behaviorally aligned", () => {
  for (const input of [
    completeBrief,
    { ...completeBrief, rights: "unknown" },
    { ...completeBrief, budget: "" },
    { ...completeBrief, contentType: "unknown" }
  ]) {
    assert.deepEqual(buildWorkerProductionPlan(input), buildCreativeProductionPlan(input));
  }
});
