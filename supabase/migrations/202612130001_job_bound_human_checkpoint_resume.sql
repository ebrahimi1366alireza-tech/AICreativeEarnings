-- Bind a human checkpoint to the exact assistant job and resume that same job
-- only after the owner explicitly marks the step complete.
alter table public.human_verification_handoffs
  add column if not exists assistant_job_id uuid
  references public.assistant_jobs(id) on delete set null;

create index if not exists human_verification_handoffs_job_created
  on public.human_verification_handoffs(assistant_job_id, created_at desc)
  where assistant_job_id is not null;

create unique index if not exists human_verification_handoffs_one_active_per_job
  on public.human_verification_handoffs(assistant_job_id)
  where assistant_job_id is not null
    and status in ('pending_user','notified','opened');

alter table public.assistant_jobs
  drop constraint if exists assistant_jobs_status_check;
alter table public.assistant_jobs
  add constraint assistant_jobs_status_check
  check (status in ('queued','running','review_required','paused_for_human','failed'));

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

  select status into v_status
  from public.assistant_jobs
  where id = p_job_id and owner_id = v_owner
  for update;
  if not found then raise exception 'Assistant job not found'; end if;

  if v_status not in ('queued','running','review_required','paused_for_human') then
    raise exception 'Assistant job cannot be paused from its current state';
  end if;

  select id into v_handoff_id
  from public.human_verification_handoffs
  where assistant_job_id = p_job_id
    and status in ('pending_user','notified','opened')
    and (expires_at is null or expires_at > now())
  order by created_at desc
  limit 1;
  if v_handoff_id is not null then
    update public.assistant_jobs
      set status = 'paused_for_human', locked_at = null, updated_at = now()
      where id = p_job_id and owner_id = v_owner
        and status in ('queued','running','review_required');
    return v_handoff_id;
  end if;

  update public.human_verification_handoffs
    set status = 'expired', updated_at = now()
    where assistant_job_id = p_job_id
      and status in ('pending_user','notified','opened')
      and expires_at is not null and expires_at <= now();

  insert into public.human_verification_handoffs(
    owner_id, assistant_job_id, action_type, title, description,
    provider_url, platform, opportunity_id, status, expires_at
  ) values (
    v_owner, p_job_id, p_action_type, btrim(p_title), p_description,
    p_provider_url, nullif(p_platform,''), nullif(p_opportunity_id,''),
    'pending_user', p_expires_at
  ) returning id into v_handoff_id;

  update public.assistant_jobs
    set status = 'paused_for_human', locked_at = null, updated_at = now()
    where id = p_job_id and owner_id = v_owner
      and status in ('queued','running','review_required');
  return v_handoff_id;
end;
$function$;

create or replace function public.complete_assistant_human_handoff(
  p_handoff_id uuid
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_handoff public.human_verification_handoffs%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_handoff
  from public.human_verification_handoffs
  where id = p_handoff_id and owner_id = auth.uid()
  for update;
  if not found then return jsonb_build_object('completed', false, 'resumed', false); end if;
  if v_handoff.status = 'user_marked_complete' then return jsonb_build_object('completed', false, 'resumed', false); end if;
  if v_handoff.status not in ('pending_user','notified','opened') then return jsonb_build_object('completed', false, 'resumed', false); end if;
  if v_handoff.expires_at is not null and v_handoff.expires_at <= now() then
    update public.human_verification_handoffs
      set status = 'expired', updated_at = now()
      where id = p_handoff_id;
    return jsonb_build_object('completed', false, 'resumed', false);
  end if;

  if v_handoff.assistant_job_id is not null then
    update public.assistant_jobs
      set status = 'queued', locked_at = null, next_attempt_at = now(),
          payload = payload - 'humanCheckpoint',
          error = null, completed_at = null, updated_at = now()
      where id = v_handoff.assistant_job_id
        and owner_id = auth.uid()
        and status = 'paused_for_human';
    if not found then return jsonb_build_object('completed', false, 'resumed', false); end if;
  end if;

  update public.human_verification_handoffs
    set status = 'user_marked_complete',
        user_completed_at = now(),
        updated_at = now()
    where id = p_handoff_id;
  return jsonb_build_object('completed', true, 'resumed', v_handoff.assistant_job_id is not null);
end;
$function$;

revoke all on function public.create_assistant_human_handoff(uuid,text,text,text,text,text,text,timestamptz) from public, anon;
revoke all on function public.complete_assistant_human_handoff(uuid) from public, anon;
grant execute on function public.create_assistant_human_handoff(uuid,text,text,text,text,text,text,timestamptz) to authenticated, service_role;
grant execute on function public.complete_assistant_human_handoff(uuid) to authenticated;
