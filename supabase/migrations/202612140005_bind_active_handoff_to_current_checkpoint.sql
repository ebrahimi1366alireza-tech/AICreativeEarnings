-- A previous handoff must not be reused after the job has advanced to a
-- different checkpoint. Only the service-side worker may create a job handoff.
begin;

create or replace function public.create_assistant_human_handoff(
  p_job_id uuid,
  p_action_type text,
  p_title text,
  p_description text,
  p_provider_url text,
  p_platform text default null,
  p_opportunity_id text default null,
  p_expires_at timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_owner uuid := auth.uid();
  v_status text;
  v_checkpoint_key text;
  v_handoff_id uuid;
begin
  if v_owner is null and auth.role() = 'service_role' then
    select owner_id into v_owner from public.assistant_jobs where id = p_job_id;
  end if;
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_action_type not in (
    'gmail_login_or_google_consent','phone_verification','passport_upload_or_scan',
    'face_liveness','kyc_identity_details','kyc_address_proof','captcha',
    'legal_consent','permission_consent','final_confirmation','other_human_action'
  ) then raise exception 'Unsupported human action type'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 180 then raise exception 'Invalid title'; end if;
  if p_description is null or char_length(p_description) > 1000 then raise exception 'Invalid description'; end if;
  if p_provider_url is null or p_provider_url !~ '^https://' then raise exception 'Official HTTPS provider URL required'; end if;

  select status, checkpoint_key into v_status, v_checkpoint_key
  from public.assistant_jobs
  where id = p_job_id and owner_id = v_owner
  for update;
  if not found then raise exception 'Assistant job not found'; end if;
  if v_status <> 'paused_for_human' or v_checkpoint_key is null then
    raise exception 'Assistant job must be paused with a durable checkpoint';
  end if;

  update public.human_verification_handoffs
    set status = 'expired', updated_at = now()
    where assistant_job_id = p_job_id
      and status in ('pending_user','notified','opened')
      and checkpoint_key is distinct from v_checkpoint_key;

  select id into v_handoff_id
  from public.human_verification_handoffs
  where assistant_job_id = p_job_id
    and checkpoint_key = v_checkpoint_key
    and status in ('pending_user','notified','opened')
    and (expires_at is null or expires_at > now())
  order by created_at desc
  limit 1;
  if v_handoff_id is not null then return v_handoff_id; end if;

  insert into public.human_verification_handoffs(
    owner_id, assistant_job_id, action_type, title, description,
    provider_url, platform, opportunity_id, status, expires_at
  ) values (
    v_owner, p_job_id, p_action_type, btrim(p_title), p_description,
    p_provider_url, nullif(p_platform,''), nullif(p_opportunity_id,''),
    'pending_user', p_expires_at
  ) returning id into v_handoff_id;

  return v_handoff_id;
end;
$function$;

revoke all on function public.create_assistant_human_handoff(uuid,text,text,text,text,text,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.create_assistant_human_handoff(uuid,text,text,text,text,text,text,timestamptz)
  to service_role;

commit;
