-- Allow an authenticated owner to explicitly consent to model processing for an already completed, consent-blocked job.
-- This operation requeues only that existing job; it never creates a new assistant_jobs row.
create or replace function public.authorize_assistant_job_model_processing(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  affected integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.assistant_jobs
  set
    payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object('allowExternalProcessing', true),
    status = 'queued',
    result = null,
    error = null,
    updated_at = now()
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
grant execute on function public.authorize_assistant_job_model_processing(uuid) to authenticated;
