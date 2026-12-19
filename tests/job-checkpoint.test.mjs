import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSISTANT_CHECKPOINT_VERSION,
  createAssistantCheckpoint,
  validateAssistantCheckpoint
} from "../supabase/functions/assistant-jobs-worker/job-checkpoint.mjs";

const base = {
  jobId: "123e4567-e89b-42d3-a456-426614174000",
  ownerId: "123e4567-e89b-42d3-a456-426614174001",
  checkpointKey: "opaque-checkpoint-key-0001",
  stage: "quality_review",
  completedStages: ["opportunity_triage", "creative_production"],
  resumeData: { draftId: "draft-17", revision: 2, flags: ["rights_check_pending"] }
};

test("creates a versioned, owner- and job-bound checkpoint", () => {
  const checkpoint = createAssistantCheckpoint(base);
  assert.equal(checkpoint.version, ASSISTANT_CHECKPOINT_VERSION);
  assert.equal(checkpoint.jobId, base.jobId);
  assert.equal(checkpoint.ownerId, base.ownerId);
  assert.deepEqual(validateAssistantCheckpoint(checkpoint), { ok: true, checkpoint });
});

test("rejects a checkpoint presented for another owner or job", () => {
  const checkpoint = createAssistantCheckpoint(base);
  assert.equal(validateAssistantCheckpoint(checkpoint, { ownerId: "123e4567-e89b-42d3-a456-426614174002" }).reason, "owner_mismatch");
  assert.equal(validateAssistantCheckpoint(checkpoint, { jobId: "123e4567-e89b-42d3-a456-426614174002" }).reason, "job_mismatch");
});

test("rejects a replayed or mismatched checkpoint key", () => {
  const checkpoint = createAssistantCheckpoint(base);
  assert.equal(validateAssistantCheckpoint(checkpoint, { checkpointKey: "different-checkpoint-key" }).reason, "checkpoint_mismatch");
});

test("rejects unsupported versions and unknown stages", () => {
  const checkpoint = createAssistantCheckpoint(base);
  assert.equal(validateAssistantCheckpoint({ ...checkpoint, version: 99 }).reason, "unsupported_version");
  assert.throws(() => createAssistantCheckpoint({ ...base, stage: "run_payment" }), /Unsupported checkpoint stage/);
});

test("rejects secret-bearing fields recursively", () => {
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { nested: { accessToken: "do-not-store" } } }), /Sensitive field/);
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { otp: "123456" } }), /Sensitive field/);
});

test("rejects invalid identities, duplicate stages, and the current stage in completed stages", () => {
  assert.throws(() => createAssistantCheckpoint({ ...base, ownerId: "not-a-uuid" }), /valid jobId and ownerId/);
  assert.throws(() => createAssistantCheckpoint({ ...base, completedStages: ["opportunity_triage", "opportunity_triage"] }), /unique/);
  assert.throws(() => createAssistantCheckpoint({ ...base, completedStages: ["quality_review"] }), /unique/);
});

test("rejects oversized checkpoints and unsupported object values", () => {
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { first: "x".repeat(4_000), second: "x".repeat(4_000), third: "x".repeat(4_000), fourth: "x".repeat(4_000), fifth: "x".repeat(4_000), sixth: "x".repeat(4_000), seventh: "x".repeat(4_000) } }), /24 KB/);
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { date: new Date() } }), /Unsupported value/);
});

test("fails closed for malformed checkpoints", () => {
  assert.deepEqual(validateAssistantCheckpoint(null), { ok: false, reason: "unsupported_version" });
  assert.deepEqual(validateAssistantCheckpoint({ ...base, version: 1, unexpectedField: true }), { ok: false, reason: "non_canonical_checkpoint" });
});


test("detaches and deeply freezes nested checkpoint data", () => {
  const source = { nested: { label: "original" }, items: ["first"] };
  const checkpoint = createAssistantCheckpoint({ ...base, resumeData: source });
  source.nested.label = "mutated outside";
  source.items.push("second");
  assert.equal(checkpoint.resumeData.nested.label, "original");
  assert.deepEqual(checkpoint.resumeData.items, ["first"]);
  assert.equal(Object.isFrozen(checkpoint), true);
  assert.equal(Object.isFrozen(checkpoint.resumeData), true);
  assert.equal(Object.isFrozen(checkpoint.resumeData.nested), true);
  assert.equal(Object.isFrozen(checkpoint.resumeData.items), true);
  assert.throws(() => { checkpoint.resumeData.nested.label = "mutated inside"; }, TypeError);
  assert.throws(() => { checkpoint.resumeData.items.push("mutated inside"); }, TypeError);
});


test("copies hostile JSON keys as inert own data without prototype pollution", () => {
  const hostile = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
  const checkpoint = createAssistantCheckpoint({ ...base, resumeData: hostile });
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(Object.hasOwn(checkpoint.resumeData, "__proto__"), true);
  assert.deepEqual(checkpoint.resumeData.__proto__, { polluted: true });
  assert.deepEqual(checkpoint.resumeData.constructor, { prototype: { polluted: true } });
  assert.equal(Object.getPrototypeOf(checkpoint.resumeData), Object.prototype);
  assert.equal(validateAssistantCheckpoint(checkpoint).ok, true);
});


test("rejects credential and identity secrets at every nesting depth", () => {
  for (const key of ["refreshToken", "sessionId", "passportNumber", "privateKey", "seedPhrase", "authorization"]) {
    const resumeData = { safe: [{ deeper: { [key]: "sensitive" } }] };
    assert.throws(() => createAssistantCheckpoint({ ...base, resumeData }), /Sensitive field/);
  }
});

test("preserves nested arrays while detaching every mutable input reference", () => {
  const source = { rows: [[{ value: "before" }]] };
  const checkpoint = createAssistantCheckpoint({ ...base, resumeData: source });
  source.rows[0][0].value = "after";
  assert.equal(checkpoint.resumeData.rows[0][0].value, "before");
  assert.equal(Object.isFrozen(checkpoint.resumeData.rows[0][0]), true);
  assert.throws(() => { checkpoint.resumeData.rows[0][0].value = "tampered"; }, TypeError);
});

test("validates all supplied identity bindings together", () => {
  const checkpoint = createAssistantCheckpoint(base);
  assert.equal(validateAssistantCheckpoint(checkpoint, {
    jobId: base.jobId, ownerId: base.ownerId, checkpointKey: base.checkpointKey
  }).ok, true);
  assert.equal(validateAssistantCheckpoint(checkpoint, {
    jobId: base.jobId, ownerId: base.ownerId, checkpointKey: "wrong-key-000000"
  }).reason, "checkpoint_mismatch");
});

test("rejects non-finite numeric values and deeply nested non-JSON values", () => {
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { amount: Infinity } }), /Non-finite number/);
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { list: [undefined] } }), /Unsupported value/);
});


test("requires completed stages to be an ordered prefix before the checkpoint stage", () => {
  assert.throws(() => createAssistantCheckpoint({
    ...base, completedStages: ["creative_production", "opportunity_triage"]
  }), /ordered sequence/);
  assert.throws(() => createAssistantCheckpoint({
    ...base, stage: "creative_production", completedStages: ["quality_review"]
  }), /ordered sequence/);
  assert.doesNotThrow(() => createAssistantCheckpoint({
    ...base, stage: "quality_review", completedStages: ["opportunity_triage", "creative_production"]
  }));
});


test("accepts full assistant drafts in checkpoints within the aggregate storage limit", () => {
  const longDraft = "متن خروجی آزمایشی ".repeat(260);
  const checkpoint = createAssistantCheckpoint({
    ...base,
    stage: "delivery_preparation",
    completedStages: ["opportunity_triage", "creative_production", "quality_review"],
    resumeData: {
      modelReviews: [
        { id: "opportunity_triage", output: "بررسی فرصت ".repeat(100) },
        { id: "creative_production", output: longDraft },
        { id: "quality_review", output: longDraft }
      ],
      pendingAssistantId: "delivery_preparation"
    }
  });
  assert.ok(checkpoint.resumeData.modelReviews[1].output.length > 4_000);
  assert.equal(validateAssistantCheckpoint(checkpoint).ok, true);
});

test("rejects checkpoint strings above the expanded quality-review limit", () => {
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { text: "x".repeat(9_001) } }), /String exceeds the safe limit/);
});

test("rejects excessive JSON nesting before serialization", () => {
  let nested = "leaf";
  for (let i = 0; i < 18; i++) nested = { child: nested };
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: nested }), /nesting exceeds/);
});

test("rejects arrays with excessive item counts", () => {
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: { items: Array(201).fill("x") } }), /Array exceeds/);
});

test("rejects objects with excessive property counts", () => {
  const wide = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`key${i}`, i]));
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: wide }), /too many keys/);
});

test("rejects checkpoints with excessive aggregate JSON node counts", () => {
  const wide = { items: Array.from({ length: 200 }, (_, i) => Object.fromEntries(Array.from({ length: 10 }, (_, j) => [`v${j}`, i + j]))) };
  assert.throws(() => createAssistantCheckpoint({ ...base, resumeData: wide }), /too many values/);
});


test("fits all five role outputs including a full 9,000-character quality review in one checkpoint", () => {
  const checkpoint = createAssistantCheckpoint({
    ...base,
    stage: "task_execution_review",
    completedStages: [
      "opportunity_triage",
      "creative_production",
      "quality_review",
      "delivery_preparation",
      "earnings_audit",
      "task_execution_prepare"
    ],
    resumeData: {
      modelReviews: [
        { id: "opportunity_triage", output: "t".repeat(1_400) },
        { id: "creative_production", output: "p".repeat(7_000) },
        { id: "quality_review", output: "q".repeat(9_000) },
        { id: "delivery_preparation", output: "d".repeat(1_400) },
        { id: "earnings_audit", output: "e".repeat(1_400) }
      ],
      pendingAssistantId: null
    }
  });
  assert.equal(checkpoint.resumeData.modelReviews[2].output.length, 9_000);
  assert.equal(validateAssistantCheckpoint(checkpoint).ok, true);
});
