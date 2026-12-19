create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

create table if not exists public.assistant_jobs (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  payload jsonb not null,
  status text not null default 'queued'
    check (status in ('queued','running','review_required','failed')),
  result jsonb,
  error text,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 5),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists assistant_jobs_owner_created_idx
  on public.assistant_jobs(owner_id, created_at desc);
create index if not exists assistant_jobs_claim_idx
  on public.assistant_jobs(status, next_attempt_at, created_at)
  where status in ('queued','running');

alter table public.assistant_jobs enable row level security;

drop policy if exists "Users read own assistant jobs" on public.assistant_jobs;
create policy "Users read own assistant jobs"
  on public.assistant_jobs for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users enqueue own assistant jobs" on public.assistant_jobs;
create policy "Users enqueue own assistant jobs"
  on public.assistant_jobs for insert to authenticated
  with check ((select auth.uid()) = owner_id and status = 'queued' and attempts = 0);

grant select, insert on public.assistant_jobs to authenticated;
grant all on public.assistant_jobs to service_role;

create or replace function public.claim_assistant_jobs(p_limit integer default 3)
returns setof public.assistant_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.assistant_jobs
  set status = 'failed',
      error = coalesce(error, 'Worker lock expired after maximum attempts.'),
      locked_at = null,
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
    order by created_at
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
$$;

create or replace function public.finish_assistant_job(
  p_job_id uuid,
  p_status text,
  p_result jsonb default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status = 'review_required' then
    update public.assistant_jobs
    set status = 'review_required',
        result = p_result,
        error = null,
        locked_at = null,
        completed_at = now(),
        updated_at = now()
    where id = p_job_id and status = 'running';
  elsif p_status = 'failed' then
    update public.assistant_jobs
    set status = case when attempts < max_attempts then 'queued' else 'failed' end,
        error = left(coalesce(p_error, 'Assistant job failed.'), 2000),
        next_attempt_at = now() + make_interval(secs => least(300, 15 * attempts)),
        locked_at = null,
        updated_at = now(),
        completed_at = case when attempts < max_attempts then null else now() end
    where id = p_job_id and status = 'running';
  else
    raise exception 'Invalid assistant job completion status';
  end if;
end;
$$;

revoke all on function public.claim_assistant_jobs(integer) from public, anon, authenticated;
revoke all on function public.finish_assistant_job(uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.claim_assistant_jobs(integer) to service_role;
grant execute on function public.finish_assistant_job(uuid, text, jsonb, text) to service_role;
