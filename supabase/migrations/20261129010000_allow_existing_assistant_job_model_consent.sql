-- Allow owners to consent to model processing for an existing consent-blocked assistant job.
-- The invoker runs under the signed-in user's role; RLS and column grants remain enforced.
revoke update on table public.assistant_jobs from authenticated;
grant update (payload, status, result, error, updated_at)
  on table public.assistant_jobs to authenticated;

drop policy if exists "Users consent to model processing for own assistant jobs" on public.assistant_jobs;
create policy "Users consent to model processing for own assistant jobs"
on public.assistant_jobs
for update
to authenticated
using (
  (select auth.uid()) = owner_id
  and status = 'review_required'
  and result -> 'modelExecution' ->> 'status' = 'consent_required'
  and coalesce(payload ->> 'allowExternalProcessing', 'false') <> 'true'
)
with check (
  (select auth.uid()) = owner_id
  and status = 'queued'
  and payload ->> 'allowExternalProcessing' = 'true'
  and result is null
);

create or replace function public.authorize_assistant_job_model_processing(p_job_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.assistant_jobs
  set
    payload = coalesce(payload, '{}'::jsonb) || pg_catalog.jsonb_build_object('allowExternalProcessing', true),
    status = 'queued',
    result = null,
    error = null,
    updated_at = pg_catalog.now()
  where id = p_job_id
    and owner_id = auth.uid()
    and status = 'review_required'
    and result -> 'modelExecution' ->> 'status' = 'consent_required'
    and coalesce(payload ->> 'allowExternalProcessing', 'false') <> 'true';

  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke all on function public.authorize_assistant_job_model_processing(uuid) from public;
revoke all on function public.authorize_assistant_job_model_processing(uuid) from anon;
grant execute on function public.authorize_assistant_job_model_processing(uuid) to authenticated;
