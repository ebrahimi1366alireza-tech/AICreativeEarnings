import test from "node:test";
import assert from "node:assert/strict";
import { runFiveAssistantReviews } from "../supabase/functions/assistant-jobs-worker/five-assistant-model-reviews.mjs";
import { routeTaskExecution } from "../supabase/functions/assistant-jobs-worker/task-execution-router.mjs";
import { createAssistantCheckpoint, validateAssistantCheckpoint } from "../supabase/functions/assistant-jobs-worker/job-checkpoint.mjs";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const worker = read("../supabase/functions/assistant-jobs-worker/index.ts");
const migration = read("../supabase/migrations/202612140003_assistant_job_lease_checkpoint_cas.sql");

const identity = {
  jobId: "11111111-1111-4111-8111-111111111111",
  ownerId: "22222222-2222-4222-8222-222222222222"
};

function checkpoint(stage, completedStages, resumeData) {
  return createAssistantCheckpoint({
    ...identity,
    checkpointKey: "checkpoint-key-00000001",
    stage,
    completedStages,
    resumeData
  });
}

test("checkpoint validation accepts JSONB key reordering but rejects identity mismatch", () => {
  const original = checkpoint("quality_review", ["opportunity_triage", "creative_production"], { safe: true });
  const reordered = {
    resumeData: { safe: true },
    completedStages: ["opportunity_triage", "creative_production"],
    stage: "quality_review",
    checkpointKey: original.checkpointKey,
    ownerId: original.ownerId,
    jobId: original.jobId,
    version: original.version
  };
  assert.equal(validateAssistantCheckpoint(reordered, { ...identity, checkpointKey: original.checkpointKey }).ok, true);
  assert.equal(validateAssistantCheckpoint(reordered, { ...identity, ownerId: "33333333-3333-4333-8333-333333333333" }).reason, "owner_mismatch");
});

test("five assistant reviews resume after saved results without repeating completed calls", async () => {
  let calls = 0;
  const snapshots = [];
  const modelClient = {
    enabled: true,
    complete: async () => { calls++; return { ok: true, content: "تحلیل کمکی", model: "test-model" }; }
  };
  try {
    await runFiveAssistantReviews({
      input: { allowExternalProcessing: true },
      modelClient,
      onCheckpoint: async value => {
        snapshots.push(value);
        if (value.resumeData.pendingAssistantId === null && value.resumeData.modelReviews.length === 2) {
          throw new Error("simulated worker interruption after durable checkpoint");
        }
      }
    });
  } catch (error) {
    assert.match(error.message, /simulated worker interruption/);
  }

  assert.equal(calls, 2);
  assert.equal(snapshots[0].resumeData.pendingAssistantId, "opportunity_triage");
  const saved = snapshots.at(-1);
  const resumed = await runFiveAssistantReviews({
    input: { allowExternalProcessing: true },
    modelClient,
    resumeReviews: saved.resumeData.modelReviews,
    pendingAssistantId: saved.resumeData.pendingAssistantId
  });
  assert.equal(resumed.reviews.length, 5);
  assert.equal(resumed.externalCalls, 3);
  assert.equal(calls, 5);
});

test("an interrupted in-flight assistant request is paused rather than replayed", async () => {
  let calls = 0;
  await assert.rejects(
    runFiveAssistantReviews({
      input: { allowExternalProcessing: true },
      modelClient: { enabled: true, complete: async () => { calls++; return { ok: true, content: "no" }; } },
      pendingAssistantId: "opportunity_triage"
    }),
    error => error.name === "CheckpointNeedsHumanReview" && error.checkpointPauseRequired === true
  );
  assert.equal(calls, 0);
});

test("an uncertain pending request stays paused even if provider access is later disabled", async () => {
  await assert.rejects(
    runFiveAssistantReviews({
      input: { allowExternalProcessing: false },
      modelClient: { enabled: false },
      pendingAssistantId: "opportunity_triage"
    }),
    error => error.name === "CheckpointNeedsHumanReview" && error.checkpointPauseRequired === true
  );
});

test("task execution restores a saved text draft without another provider request", async () => {
  let calls = 0;
  const snapshots = [];
  const input = {
    title: "Resume test",
    taskType: "task_execution",
    contentType: "text",
    message: "Write a short neutral draft.",
    allowExternalProcessing: true,
    budget: "0",
    rights: "owned"
  };
  const first = await routeTaskExecution(input, {
    modelClient: { enabled: true, status: "ready", connectionVerified: true, complete: async () => { calls++; return { ok: true, content: "Draft output", model: "test-model" }; } },
    onCheckpoint: async value => snapshots.push(value)
  });
  assert.ok(first.execution.providerInvocationCount > 0);
  assert.equal(snapshots.at(-1).stage, "earnings_audit");
  const resumed = await routeTaskExecution(input, {
    modelClient: { enabled: true, status: "ready", connectionVerified: true, complete: async () => { calls++; return { ok: true, content: "duplicate" }; } },
    resumeCheckpoint: checkpoint("task_execution_review", ["task_execution_prepare"], snapshots.at(-1).resumeData),
    onCheckpoint: async value => snapshots.push(value)
  });
  assert.equal(resumed.execution.providerInvocationCount, 0);
  assert.equal(resumed.stages[1].output.content, "Draft output");
  assert.equal(calls, first.execution.providerInvocationCount);
});


test("task execution does not repeat a provider request left in the pending state", async () => {
  let calls = 0;
  const input = {
    title: "Interrupted request",
    taskType: "task_execution",
    contentType: "text",
    message: "Write a short neutral draft.",
    allowExternalProcessing: true,
    budget: "0",
    rights: "owned"
  };
  await assert.rejects(
    routeTaskExecution(input, {
      modelClient: { enabled: true, status: "ready", connectionVerified: true, complete: async () => { calls++; return { ok: true, content: "duplicate" }; } },
      resumeCheckpoint: checkpoint("task_execution_prepare", [], { modelReviews: [], pendingAssistantId: "opportunity_triage" })
    }),
    error => error.name === "CheckpointNeedsHumanReview" && error.checkpointPauseRequired === true
  );
  assert.equal(calls, 0);
});

test("worker restores checkpoints and safely pauses interrupted provider requests", () => {
  assert.match(worker, /validateAssistantCheckpoint\(latestCheckpoint/);
  assert.match(worker, /resumeCheckpoint,/);
  assert.match(worker, /save_assistant_job_checkpoint/);
  assert.match(worker, /pause_assistant_job_for_human/);
  assert.match(worker, /quarantine_assistant_job_checkpoint/);
  assert.match(migration, /or \(status = 'running' and locked_at < now\(\) - interval '5 minutes'\)/i);
  assert.match(migration, /create or replace function public\.quarantine_assistant_job_checkpoint/i);
  assert.match(migration, /grant execute on function public\.quarantine_assistant_job_checkpoint\(uuid, uuid, uuid, text\) to service_role/i);
});


test("worker response counts an interrupted request as paused only after the pause RPC confirms it", () => {
  const branch = worker.slice(worker.indexOf('if ((error as any)?.checkpointPauseRequired === true)'), worker.indexOf('const { error: finishError'));
  assert.match(branch, /safelyPaused = !paused\.error && paused\.data === true/);
  const successBranch = branch.split("} else {")[0];
  const failureBranch = branch.split("} else {")[1];
  assert.match(successBranch, /pausedForHuman\+\+/);
  assert.doesNotMatch(successBranch, /failed\+\+/);
  assert.match(failureBranch, /quarantine_assistant_job_checkpoint[\s\S]*failed\+\+/);
});
