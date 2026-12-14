-- Durable checkpoint envelope and lease-token compare-and-set primitives.
-- This migration is source-only in this PR; it has NOT been applied to production.

begin;

alter table public.assistant_jobs
  add column if not exists lease_token uuid,
  add column if not exists checkpoint jsonb,
  add column if not exists checkpoint_key text,
  add column if not exists checkpoint_updated_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.assistant_jobs'::regclass
      and conname = 'assistant_jobs_checkpoint_envelope_check'
  ) then
    alter table public.assistant_jobs
      add constraint assistant_jobs_checkpoint_envelope_check
      check (
        (checkpoint is null and checkpoint_key is null)
        or (
          jsonb_typeof(checkpoint) = 'object'
          and coalesce(checkpoint->>'version', '') = '1'
          and coalesce(checkpoint->>'jobId', '') = id::text
          and coalesce(checkpoint->>'ownerId', '') = owner_id::text
          and coalesce(checkpoint_key, '') = coalesce(checkpoint->>'checkpointKey', '')
          and coalesce(char_length(checkpoint_key), 0) between 16 and 128
          and coalesce(checkpoint->>'stage', '') in (
            'opportunity_triage','creative_production','quality_review',
            'delivery_preparation','earnings_audit',
            'task_execution_prepare','task_execution_review'
          )
          and coalesce(jsonb_typeof(checkpoint->'completedStages'), '') = 'array'
          and coalesce(jsonb_typeof(checkpoint->'resumeData'), '') = 'object'
          and octet_length(checkpoint::text) <= 12000
        )
      ) not valid;
  end if;
end $$;

alter table public.assistant_jobs
  validate constraint assistant_jobs_checkpoint_envelope_check;

create or replace function public.claim_assistant_jobs_with_lease(p_limit integer default 1)
returns setof public.assistant_jobs
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  update public.assistant_jobs
  set status = case when checkpoint is not null then 'paused_for_human' else 'failed' end,
      error = coalesce(error, case when checkpoint is not null
        then 'Worker lease expired at the retry limit; checkpoint requires human review.'
        else 'Worker lock expired after maximum attempts.' end),
      locked_at = null,
      lease_token = null,
      updated_at = now()
  where status = 'running'
    and locked_at < now() - interval '5 minutes'
    and attempts >= max_attempts;

  return query
  with candidates as (
    select id
    from public.assistant_jobs
    where attempts < max_attempts
      and (
        (status = 'queued' and next_attempt_at <= now())
        or (status = 'running' and locked_at < now() - interval '5 minutes')
      )
    order by
      case when payload->>'allowExternalProcessing' = 'true' then 0 else 1 end,
      created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 1), 5))
  )
  update public.assistant_jobs j
  set status = 'running',
      attempts = j.attempts + 1,
      locked_at = now(),
      lease_token = gen_random_uuid(),
      updated_at = now()
  from candidates c
  where j.id = c.id
  returning j.*;
end;
$function$;

create or replace function public.finish_assistant_job_with_lease(
  p_job_id uuid,
  p_lease_token uuid,
  p_status text,
  p_result jsonb default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  affected integer;
begin
  if p_job_id is null or p_lease_token is null then
    raise exception 'Job ID and lease token are required';
  end if;

  if p_status = 'review_required' then
    update public.assistant_jobs
    set status = 'review_required',
        result = p_result,
        error = null,
        locked_at = null,
        lease_token = null,
        checkpoint = null,
        checkpoint_key = null,
        checkpoint_updated_at = null,
        completed_at = now(),
        updated_at = now()
    where id = p_job_id and status = 'running' and lease_token = p_lease_token;
  elsif p_status = 'failed' then
    update public.assistant_jobs
    set status = case
          when checkpoint is not null then 'paused_for_human'
          when attempts < max_attempts then 'queued'
          else 'failed'
        end,
        error = left(coalesce(p_error, 'Assistant job failed.'), 2000),
        next_attempt_at = now() + make_interval(secs => least(300, 15 * attempts)),
        locked_at = null,
        lease_token = null,
        updated_at = now(),
        completed_at = case when attempts < max_attempts or checkpoint is not null then null else now() end
    where id = p_job_id and status = 'running' and lease_token = p_lease_token;
  else
    raise exception 'Invalid assistant job completion status';
  end if;

  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Assistant job lease is stale or no longer owned';
  end if;
end;
$function$;

create or replace function public.save_assistant_job_checkpoint(
  p_job_id uuid,
  p_owner_id uuid,
  p_lease_token uuid,
  p_checkpoint jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  affected integer;
begin
  if p_job_id is null or p_owner_id is null or p_lease_token is null
     or p_checkpoint is null or jsonb_typeof(p_checkpoint) <> 'object'
     or coalesce(p_checkpoint->>'version', '') <> '1'
     or coalesce(p_checkpoint->>'jobId', '') <> p_job_id::text
     or coalesce(p_checkpoint->>'ownerId', '') <> p_owner_id::text
     or coalesce(char_length(p_checkpoint->>'checkpointKey'), 0) not between 16 and 128
     or coalesce(p_checkpoint->>'stage', '') not in (
       'opportunity_triage','creative_production','quality_review',
       'delivery_preparation','earnings_audit',
       'task_execution_prepare','task_execution_review'
     )
     or coalesce(jsonb_typeof(p_checkpoint->'completedStages'), '') <> 'array'
     or coalesce(jsonb_typeof(p_checkpoint->'resumeData'), '') <> 'object'
     or octet_length(p_checkpoint::text) > 12000 then
    raise exception 'Invalid assistant checkpoint envelope';
  end if;

  update public.assistant_jobs
  set checkpoint = p_checkpoint,
      checkpoint_key = p_checkpoint->>'checkpointKey',
      checkpoint_updated_at = now(),
      updated_at = now()
  where id = p_job_id
    and owner_id = p_owner_id
    and status = 'running'
    and lease_token = p_lease_token;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;

create or replace function public.pause_assistant_job_for_human(
  p_job_id uuid,
  p_owner_id uuid,
  p_lease_token uuid,
  p_checkpoint jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  affected integer;
begin
  if p_job_id is null or p_owner_id is null or p_lease_token is null
     or p_checkpoint is null or jsonb_typeof(p_checkpoint) <> 'object'
     or coalesce(p_checkpoint->>'version', '') <> '1'
     or coalesce(p_checkpoint->>'jobId', '') <> p_job_id::text
     or coalesce(p_checkpoint->>'ownerId', '') <> p_owner_id::text
     or coalesce(char_length(p_checkpoint->>'checkpointKey'), 0) not between 16 and 128
     or coalesce(p_checkpoint->>'stage', '') not in (
       'opportunity_triage','creative_production','quality_review',
       'delivery_preparation','earnings_audit',
       'task_execution_prepare','task_execution_review'
     )
     or coalesce(jsonb_typeof(p_checkpoint->'completedStages'), '') <> 'array'
     or coalesce(jsonb_typeof(p_checkpoint->'resumeData'), '') <> 'object'
     or octet_length(p_checkpoint::text) > 12000 then
    raise exception 'Invalid assistant checkpoint envelope';
  end if;

  update public.assistant_jobs
  set status = 'paused_for_human',
      checkpoint = p_checkpoint,
      checkpoint_key = p_checkpoint->>'checkpointKey',
      checkpoint_updated_at = now(),
      locked_at = null,
      lease_token = null,
      updated_at = now()
  where id = p_job_id
    and owner_id = p_owner_id
    and status = 'running'
    and lease_token = p_lease_token;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;

-- A job-bound handoff must reference the exact checkpoint that paused the job.
alter table public.human_verification_handoffs
  add column if not exists checkpoint_key text;

create or replace function public.bind_handoff_to_paused_checkpoint()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare
  job_checkpoint_key text;
  job_status text;
begin
  if new.assistant_job_id is null then
    new.checkpoint_key := null;
    return new;
  end if;

  select j.checkpoint_key, j.status
    into job_checkpoint_key, job_status
  from public.assistant_jobs j
  where j.id = new.assistant_job_id
    and j.owner_id = new.owner_id;

  if not found or job_status <> 'paused_for_human'
     or job_checkpoint_key is null then
    raise exception 'Handoff requires an owner-matched job paused with a checkpoint';
  end if;

  new.checkpoint_key := job_checkpoint_key;
  return new;
end;
$function$;

drop trigger if exists bind_handoff_to_paused_checkpoint
  on public.human_verification_handoffs;
create trigger bind_handoff_to_paused_checkpoint
  before insert on public.human_verification_handoffs
  for each row execute function public.bind_handoff_to_paused_checkpoint();

-- Keep the legacy worker RPCs compatible during rollout, but prevent them
-- from reclaiming or finishing jobs that carry a v2 lease token.
create or replace function public.claim_assistant_jobs(p_limit integer default 3)
returns setof public.assistant_jobs
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  update public.assistant_jobs
  set status = 'failed',
      error = coalesce(error, 'Worker lock expired after maximum attempts.'),
      locked_at = null,
      updated_at = now()
  where status = 'running'
    and locked_at < now() - interval '5 minutes'
    and attempts >= max_attempts
    and lease_token is null;

  return query
  with candidates as (
    select id
    from public.assistant_jobs
    where attempts < max_attempts
      and lease_token is null
      and (
        (status = 'queued' and next_attempt_at <= now())
        or (status = 'running' and locked_at < now() - interval '5 minutes')
      )
    order by
      case when payload->>'allowExternalProcessing' = 'true' then 0 else 1 end,
      created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 3), 5))
  )
  update public.assistant_jobs j
  set status = 'running',
      attempts = j.attempts + 1,
      locked_at = now(),
      updated_at = now()
  from candidates c
  where j.id = c.id
  returning j.*;
end;
$function$;

create or replace function public.finish_assistant_job(
  p_job_id uuid,
  p_status text,
  p_result jsonb default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_status = 'review_required' then
    update public.assistant_jobs
    set status = 'review_required',
        result = p_result,
        error = null,
        locked_at = null,
        completed_at = now(),
        updated_at = now()
    where id = p_job_id and status = 'running' and lease_token is null;
  elsif p_status = 'failed' then
    update public.assistant_jobs
    set status = case
          when attempts < max_attempts then 'queued'
          when checkpoint is not null then 'paused_for_human'
          else 'failed'
        end,
        error = left(coalesce(p_error, 'Assistant job failed.'), 2000),
        next_attempt_at = now() + make_interval(secs => least(300, 15 * attempts)),
        locked_at = null,
        updated_at = now(),
        completed_at = case when attempts < max_attempts then null else now() end
    where id = p_job_id and status = 'running' and lease_token is null;
  else
    raise exception 'Invalid assistant job completion status';
  end if;
end;
$function$;

revoke all on function public.claim_assistant_jobs(integer) from public, anon, authenticated;
revoke all on function public.finish_assistant_job(uuid, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.bind_handoff_to_paused_checkpoint() from public, anon, authenticated;
grant execute on function public.claim_assistant_jobs(integer) to service_role;
grant execute on function public.finish_assistant_job(uuid, text, jsonb, text) to service_role;

create or replace function public.quarantine_assistant_job_checkpoint(
  p_job_id uuid,
  p_owner_id uuid,
  p_lease_token uuid,
  p_error text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  affected integer;
begin
  update public.assistant_jobs
  set status = 'paused_for_human',
      error = left(coalesce(p_error, 'Checkpoint validation failed; human review required.'), 1000),
      locked_at = null,
      lease_token = null,
      updated_at = now()
  where id = p_job_id
    and owner_id = p_owner_id
    and status = 'running'
    and lease_token = p_lease_token;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;

revoke all on function public.claim_assistant_jobs_with_lease(integer) from public, anon, authenticated;
revoke all on function public.finish_assistant_job_with_lease(uuid, uuid, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.save_assistant_job_checkpoint(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.pause_assistant_job_for_human(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.quarantine_assistant_job_checkpoint(uuid, uuid, uuid, text) from public, anon, authenticated;

grant execute on function public.claim_assistant_jobs_with_lease(integer) to service_role;
grant execute on function public.finish_assistant_job_with_lease(uuid, uuid, text, jsonb, text) to service_role;
grant execute on function public.save_assistant_job_checkpoint(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.pause_assistant_job_for_human(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.quarantine_assistant_job_checkpoint(uuid, uuid, uuid, text) to service_role;

commit;
