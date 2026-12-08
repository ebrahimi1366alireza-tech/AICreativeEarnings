-- Prefer jobs explicitly approved for external AI processing.
-- This does not grant consent: the worker still re-checks the per-job flag
-- and all five persistent assistant grants before making any model call.
create or replace function public.claim_assistant_jobs(p_limit integer default 3)
returns setof public.assistant_jobs
language plpgsql
security definer
set search_path to 'public'
as $function$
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
