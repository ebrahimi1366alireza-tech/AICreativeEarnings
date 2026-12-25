import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const worker = read("../supabase/functions/assistant-jobs-worker/index.ts");
const migration = read("../supabase/migrations/202612140003_assistant_job_lease_checkpoint_cas.sql");

test("worker claims jobs with a fresh lease token and finishes with the same token", () => {
  assert.match(worker, /claim_assistant_jobs_with_lease/);
  assert.match(worker, /job\.lease_token/);
  assert.match(worker, /finish_assistant_job_with_lease/);
  assert.match(worker, /p_lease_token: leaseToken/);
  assert.doesNotMatch(worker, /rpc\("finish_assistant_job"/);
});

test("database claim replaces the lease token when work is claimed or reclaimed", () => {
  assert.match(migration, /add column if not exists lease_token uuid/i);
  assert.match(migration, /lease_token = gen_random_uuid\(\)/i);
  assert.match(migration, /and lease_token is null/i);
  assert.match(migration, /where id = p_job_id and status = 'running' and lease_token is null/i);
  assert.match(migration, /locked_at < now\(\) - interval '5 minutes'/i);
  assert.match(migration, /or \(status = 'running' and locked_at < now\(\) - interval '5 minutes'\)/i);
  assert.match(migration, /checkpoint is not null then 'paused_for_human' else 'failed' end/i);
  assert.match(migration, /when checkpoint is not null then 'paused_for_human'/i);
  assert.match(migration, /completed_at = case when attempts < max_attempts or checkpoint is not null then null else now\(\) end/i);
});

test("completion is compare-and-set bound to the exact current lease", () => {
  assert.match(migration, /where id = p_job_id and status = 'running' and lease_token = p_lease_token/i);
  assert.match(migration, /Assistant job lease is stale or no longer owned/i);
});

test("checkpoint persistence and human pause are owner- and lease-scoped", () => {
  assert.match(migration, /create or replace function public\.save_assistant_job_checkpoint/i);
  assert.match(migration, /create or replace function public\.pause_assistant_job_for_human/i);
  assert.match(migration, /owner_id = p_owner_id/i);
  assert.match(migration, /status = 'paused_for_human'/i);
  assert.match(migration, /checkpoint_key = p_checkpoint->>'checkpointKey'/i);
  assert.match(migration, /octet_length\(p_checkpoint::text\) > 24000/i);
  assert.match(migration, /set search_path = pg_catalog, public/i);
  assert.match(migration, /jsonb_typeof\(p_checkpoint->'completedStages'\)/i);
});

test("lease and checkpoint RPCs are not callable by browser roles", () => {
  assert.match(migration, /revoke all on function public\.claim_assistant_jobs_with_lease\(integer\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.pause_assistant_job_for_human\(uuid, uuid, uuid, jsonb\) to service_role/i);
  assert.match(migration, /grant execute on function public\.quarantine_assistant_job_checkpoint\(uuid, uuid, uuid, text\) to service_role/i);
});


test("historical review-required and failed rows are never auto-reclaimed by the worker", () => {
  const candidateClaim = migration.split("with candidates as (")[1]?.split("order by")[0] || "";
  assert.match(candidateClaim, /status = 'queued' and next_attempt_at <= now\(\)/i);
  assert.match(candidateClaim, /status = 'running' and locked_at < now\(\) - interval '5 minutes'/i);
  assert.doesNotMatch(candidateClaim, /review_required|failed/i);
});
