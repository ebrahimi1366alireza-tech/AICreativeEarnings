-- Provider-owned metadata is written only by trusted server-side routes.
alter table public.human_verification_handoffs
  add column if not exists provider text,
  add column if not exists didit_environment text,
  add column if not exists didit_session_id uuid,
  add column if not exists didit_workflow_id uuid,
  add column if not exists didit_vendor_reference text,
  add column if not exists provider_status text,
  add column if not exists last_provider_event_id uuid,
  add column if not exists provider_event_timestamp timestamptz,
  add column if not exists checkpoint_key text;

create unique index if not exists human_verification_handoffs_didit_session_uq
  on public.human_verification_handoffs(didit_session_id)
  where didit_session_id is not null;

create index if not exists human_verification_handoffs_provider_owner_created
  on public.human_verification_handoffs(owner_id, provider, didit_environment, created_at desc)
  where provider is not null;

-- Authenticated users may read their own provider metadata, but cannot forge it.
revoke insert (provider, didit_environment, didit_session_id, didit_workflow_id, didit_vendor_reference,
  provider_status, last_provider_event_id, provider_event_timestamp)
  on public.human_verification_handoffs from anon, authenticated;
revoke update (provider, didit_environment, didit_session_id, didit_workflow_id, didit_vendor_reference,
  provider_status, last_provider_event_id, provider_event_timestamp)
  on public.human_verification_handoffs from anon, authenticated;

-- Create a provider handoff through a narrowly scoped authenticated RPC.
create or replace function public.create_didit_sandbox_handoff(
  p_session_id uuid,
  p_workflow_id uuid,
  p_provider_url text,
  p_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_id uuid;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_session_id is null or p_workflow_id is null then raise exception 'Session and workflow IDs are required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  update public.human_verification_handoffs set status = 'expired', updated_at = now()
    where owner_id = v_owner and provider = 'didit' and didit_environment = 'sandbox'
      and status in ('pending_user','opened','needs_review') and expires_at <= now();
  if p_provider_url is null or p_provider_url !~ '^https://' then raise exception 'HTTPS provider URL required'; end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '65 minutes' then
    raise exception 'Invalid expiry';
  end if;
  if exists (
    select 1 from public.human_verification_handoffs h
    where h.owner_id = v_owner and h.provider = 'didit'
      and h.didit_environment = 'sandbox'
      and h.status in ('pending_user','opened','needs_review')
      and h.expires_at > now()
  ) then
    raise exception 'Active Didit handoff already exists';
  end if;

  insert into public.human_verification_handoffs(
    owner_id, action_type, title, description, provider_url, status,
    provider, didit_environment, didit_session_id, didit_workflow_id,
    provider_status, expires_at
  ) values (
    v_owner, 'kyc_identity_details', 'احراز هویت آزمایشی با Didit',
    'این نشست فقط Sandbox است و نتیجه آن احراز هویت واقعی یا پذیرش حساب در پلتفرم‌های درآمدزا محسوب نمی‌شود.',
    p_provider_url, 'pending_user', 'didit', 'sandbox', p_session_id,
    p_workflow_id, 'Not Started', p_expires_at
  ) returning id into v_id;

  return jsonb_build_object('id', v_id, 'status', 'pending_user');
end;
$$;

revoke all on function public.create_didit_sandbox_handoff(uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.create_didit_sandbox_handoff(uuid, uuid, text, timestamptz) to authenticated;
