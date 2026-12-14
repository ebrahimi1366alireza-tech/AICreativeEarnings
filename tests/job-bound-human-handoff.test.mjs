import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const legacyMigration = read("../supabase/migrations/202612130001_job_bound_human_checkpoint_resume.sql");
const handoffMigration = read("../supabase/migrations/202612140002_harden_human_handoff_owner_and_status.sql");
const checkpointMigration = read("../supabase/migrations/202612140003_assistant_job_lease_checkpoint_cas.sql");
const revokeMigration = read("../supabase/migrations/202612140004_revoke_user_triggered_job_resume.sql");
const createRoute = read("../app/api/verification-handoffs/route.ts");
const patchRoute = read("../app/api/verification-handoffs/[id]/route.ts");
const actionCenter = read("../app/components/registration-action-center.tsx");
const assistantRunRoute = read("../app/api/assistants/run/route.ts");
const taskRouter = read("../supabase/functions/assistant-jobs-worker/task-execution-router.mjs");
const worker = read("../supabase/functions/assistant-jobs-worker/index.ts");
const assistantPipelineUI = read("../app/components/assistant-pipeline.tsx");

test("job-bound handoffs require the same owner and the exact paused checkpoint", () => {
  assert.match(legacyMigration, /assistant_job_id uuid/);
  assert.match(handoffMigration, /foreign key \(owner_id, assistant_job_id\)/i);
  assert.match(handoffMigration, /references public\.assistant_jobs\(owner_id, id\)/i);
  assert.match(checkpointMigration, /bind_handoff_to_paused_checkpoint/);
  assert.match(checkpointMigration, /job_checkpoint_key is null/i);
  assert.match(createRoute, /owner_id=eq\.\$\{encodeURIComponent\(session\.user\.id\)\}/);
  assert.match(createRoute, /checkpoint_key/);
  assert.match(worker, /pause_assistant_job_for_human/);
  assert.match(worker, /create_assistant_human_handoff/);
});

test("a user completion assertion never resumes or verifies an assistant job", () => {
  assert.match(legacyMigration, /function public\.complete_assistant_human_handoff/);
  assert.match(revokeMigration, /revoke all on function public\.complete_assistant_human_handoff\(uuid\)/i);
  assert.doesNotMatch(patchRoute, /complete_assistant_human_handoff/);
  assert.match(patchRoute, /user_marked_complete/);
  assert.match(patchRoute, /verified: false/);
  assert.doesNotMatch(patchRoute, /resumed: true/);
});

test("lease-token RPCs fence stale workers and persist bounded checkpoint envelopes", () => {
  assert.match(checkpointMigration, /claim_assistant_jobs_with_lease/);
  assert.match(checkpointMigration, /finish_assistant_job_with_lease/);
  assert.match(checkpointMigration, /p_lease_token/);
  assert.match(checkpointMigration, /save_assistant_job_checkpoint/);
  assert.match(checkpointMigration, /pause_assistant_job_for_human/);
  assert.match(worker, /claim_assistant_jobs_with_lease/);
  assert.match(worker, /finish_assistant_job_with_lease/);
  assert.match(worker, /validateAssistantCheckpoint/);
  assert.match(worker, /save_assistant_job_checkpoint/);
});

test("task API accepts structured HTTPS checkpoints and worker pauses atomically", () => {
  assert.match(assistantRunRoute, /input\.humanCheckpoint !== undefined/);
  assert.match(assistantRunRoute, /provider\.protocol !== "https:"/);
  assert.match(taskRouter, /function normalizeHumanCheckpoint/);
  assert.match(worker, /normalizeHumanCheckpoint\(payload\.humanCheckpoint\)/);
  assert.match(worker, /createAssistantCheckpoint/);
  assert.match(worker, /pause_assistant_job_for_human/);
  assert.ok(worker.indexOf("normalizeHumanCheckpoint(payload.humanCheckpoint)") < worker.indexOf("runAssistantPipeline(payload"));
});

test("registration action center retains a handoff if persistence or completion fails", () => {
  assert.match(actionCenter, /assistantJobId\?: string/);
  assert.match(actionCenter, /assistantJobId: action\.assistantJobId/);
  assert.match(actionCenter, /action\.assistantJobId && !action\.handoffId/);
  assert.match(actionCenter, /if \(!response\.ok\)/);
  assert.match(actionCenter, /مرحله در فهرست باقی ماند/);
});

test("task form can submit a human checkpoint and displays paused status", () => {
  assert.match(assistantPipelineUI, /مرحله انسانی لازم برای ادامه تسک/);
  assert.match(assistantPipelineUI, /humanCheckpoint: form\.taskType === "task_execution"/);
  assert.match(assistantPipelineUI, /item\.status === "paused_for_human"/);
  assert.match(assistantPipelineUI, /checkpointProviderUrl/);
});

test("job-bound handoff stays visible after a user assertion until trusted verification", () => {
  assert.match(actionCenter, /result\?\.verified !== true/);
  assert.match(actionCenter, /تأیید رسمی انجام نشده و تسک همچنان متوقف است/);
});

test("paused opportunity work keeps registration actions fully dormant", () => {
  assert.match(actionCenter, /REGISTRATION_ACTIONS_ENABLED = false/);
  assert.match(actionCenter, /if \(!REGISTRATION_ACTIONS_ENABLED\) return;/);
  assert.match(actionCenter, /if \(!REGISTRATION_ACTIONS_ENABLED\) return null;/);
  assert.doesNotMatch(actionCenter, /ثبت‌نام در پلتفرم‌های در صف بررسی/);
  assert.doesNotMatch(actionCenter, /بازکردن ثبت‌نام Taskmarket/);
  assert.doesNotMatch(actionCenter, /بازکردن ثبت‌نام Microworker\.app/);
  assert.doesNotMatch(actionCenter, /آماده‌سازی متن پروفایل Freelancer/);
});
