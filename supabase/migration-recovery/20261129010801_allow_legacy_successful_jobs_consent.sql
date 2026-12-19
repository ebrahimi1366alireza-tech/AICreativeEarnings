create or replace function public.authorize_assistant_job_model_processing(p_job_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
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
    and (
      result -> 'modelExecution' ->> 'status' = 'consent_required'
      or (result ->> 'ok' = 'true' and result -> 'modelExecution' is null)
    )
    and coalesce(payload ->> 'allowExternalProcessing', 'false') <> 'true';

  get diagnostics affected = row_count;
  return affected = 1;
end;
$function$;

revoke all on function public.authorize_assistant_job_model_processing(uuid) from public;
revoke all on function public.authorize_assistant_job_model_processing(uuid) from anon;
grant execute on function public.authorize_assistant_job_model_processing(uuid) to authenticated;
