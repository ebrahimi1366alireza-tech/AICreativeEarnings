import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/202612130001_job_bound_human_checkpoint_resume.sql");
const createRoute = read("../app/api/verification-handoffs/route.ts");
const patchRoute = read("../app/api/verification-handoffs/[id]/route.ts");
const actionCenter = read("../app/components/registration-action-center.tsx");
const assistantRunRoute = read("../app/api/assistants/run/route.ts");
const taskRouter = read("../supabase/functions/assistant-jobs-worker/task-execution-router.mjs");
const worker = read("../supabase/functions/assistant-jobs-worker/index.ts");
const assistantPipelineUI = read("../app/components/assistant-pipeline.tsx");

test("job-bound handoffs pause only the authenticated owner's existing assistant job", () => {
  assert.match(migration, /assistant_job_id uuid\s+references public\.assistant_jobs\(id\) on delete set null/);
  assert.match(migration, /where id = p_job_id and owner_id = v_owner\s+for update/i);
  assert.match(migration, /status in \('queued','running','review_required'\)/);
  assert.match(migration, /set status = 'paused_for_human', locked_at = null/);
  assert.match(migration, /assistant_jobs_status_check/);
  assert.match(migration, /'paused_for_human'/);
  assert.match(createRoute, /rpc\/create_assistant_human_handoff/);
  assert.match(createRoute, /assistantJobId/);
});

test("user completion assertion resumes the same paused job once and never marks it verified", () => {
  assert.match(migration, /function public\.complete_assistant_human_handoff/);
  assert.match(migration, /set status = 'queued', locked_at = null, next_attempt_at = now\(\)/);
  assert.match(migration, /payload = payload - 'humanCheckpoint'/);
  assert.match(migration, /status = 'paused_for_human'/);
  assert.match(migration, /set status = 'user_marked_complete'/);
  assert.match(migration, /user_completed_at = now\(\)/);
  assert.match(patchRoute, /rpc\/complete_assistant_human_handoff/);
  assert.match(patchRoute, /verified: false/);
  assert.doesNotMatch(migration, /set status = 'verified'/);
});

test("expired, repeated, and unauthenticated completions cannot resume jobs", () => {
  assert.match(migration, /auth\.uid\(\) is null/);
  assert.match(migration, /v_handoff\.status = 'user_marked_complete' then return jsonb_build_object\('completed', false, 'resumed', false\)/);
  assert.match(migration, /v_handoff\.expires_at <= now\(\)/);
  assert.match(migration, /v_handoff\.status not in \('pending_user','notified','opened'\)/);
  assert.match(migration, /revoke all on function public\.complete_assistant_human_handoff/);
  assert.match(migration, /grant execute on function public\.complete_assistant_human_handoff\(uuid\) to authenticated/);
});

test("registration action keeps a linked job paused if checkpoint persistence or resume fails", () => {
  assert.match(actionCenter, /assistantJobId\?: string/);
  assert.match(actionCenter, /assistantJobId: action\.assistantJobId/);
  assert.match(actionCenter, /action\.assistantJobId && !action\.handoffId/);
  assert.match(actionCenter, /if \(!response\.ok\)/);
  assert.match(actionCenter, /مرحله در فهرست باقی ماند/);
});

test("task API accepts only structured HTTPS human checkpoints and worker pauses the same job", () => {
  assert.match(assistantRunRoute, /input\.humanCheckpoint !== undefined/);
  assert.match(assistantRunRoute, /provider\.protocol !== "https:"/);
  assert.match(taskRouter, /function normalizeHumanCheckpoint/);
  assert.match(taskRouter, /humanCheckpoint,/);
  assert.match(worker, /normalizeHumanCheckpoint\(payload\.humanCheckpoint\)/);
  assert.match(worker, /rpc\("create_assistant_human_handoff"/);
  assert.match(worker, /status !== "paused_for_human"/);
  assert.ok(worker.indexOf("normalizeHumanCheckpoint(payload.humanCheckpoint)") < worker.indexOf("runAssistantPipeline(payload"));
  assert.match(worker, /pausedForHuman\+\+/);
  assert.match(migration, /auth\.role\(\) = 'service_role'/);
  assert.match(migration, /to authenticated, service_role/);
});

test("legacy handoffs remain completable if the additive RPC migration is not yet deployed", () => {
  assert.match(patchRoute, /resumed\.status === 404/);
  assert.match(patchRoute, /legacy handoffs are still marked complete/);
  assert.match(patchRoute, /status: "user_marked_complete", user_completed_at:/);
  assert.match(patchRoute, /resumed: resumedSameJob/);
});

test("task form can submit a human checkpoint and displays paused status", () => {
  assert.match(assistantPipelineUI, /مرحله انسانی لازم برای ادامه تسک/);
  assert.match(assistantPipelineUI, /humanCheckpoint: form\.taskType === "task_execution"/);
  assert.match(assistantPipelineUI, /item\.status === "paused_for_human"/);
  assert.match(assistantPipelineUI, /checkpointProviderUrl/);
});
