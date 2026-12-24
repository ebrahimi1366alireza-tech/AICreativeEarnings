-- Reapply the sandbox-only Didit schema after the earlier unused-draft cleanup migration.
-- All operations are idempotent; live verification remains disabled in application code.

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


-- Store verified Didit sandbox deliveries and apply their status atomically.
create table if not exists public.didit_webhook_events (
  event_id uuid primary key,
  session_id uuid not null,
  received_at timestamptz not null default now()
);

alter table public.didit_webhook_events enable row level security;
revoke all on public.didit_webhook_events from anon, authenticated;
grant select, insert, update, delete on public.didit_webhook_events to service_role;

create or replace function public.process_didit_sandbox_webhook(
  p_event_id uuid,
  p_session_id uuid,
  p_owner_id uuid,
  p_provider_status text,
  p_environment text,
  p_workflow_id uuid,
  p_event_timestamp bigint
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_status text;
  changed_id uuid;
  current_status text;
begin
  if p_environment <> 'sandbox' then
    raise exception 'Only sandbox events are accepted';
  end if;

  target_status := case p_provider_status
    when 'Approved' then 'verified'
    when 'Declined' then 'rejected'
    when 'In Review' then 'needs_review'
    when 'Abandoned' then 'rejected'
    when 'Expired' then 'expired'
    when 'Kyc Expired' then 'expired'
    when 'Awaiting User' then 'pending_user'
    when 'Not Started' then 'pending_user'
    when 'In Progress' then 'opened'
    when 'Resubmitted' then 'needs_review'
    else null
  end;

  if target_status is null then
    raise exception 'Unsupported Didit status';
  end if;

  select h.id, h.status into changed_id, current_status
  from public.human_verification_handoffs h
  where h.didit_session_id = p_session_id
    and h.didit_workflow_id = p_workflow_id
    and h.owner_id = p_owner_id
    and h.provider = 'didit'
    and h.didit_environment = 'sandbox'
    and (h.expires_at is null or h.expires_at > now())
  for update;
  if changed_id is null then
    raise exception 'Session, owner, workflow or expiry mismatch';
  end if;

  insert into public.didit_webhook_events(event_id, session_id)
  values (p_event_id, p_session_id)
  on conflict (event_id) do nothing;
  if not found then
    return jsonb_build_object('duplicate', true);
  end if;

  if current_status in ('rejected', 'expired') then
    return jsonb_build_object('duplicate', false, 'ignored', true, 'status', current_status);
  end if;

  update public.human_verification_handoffs
  set provider_status = p_provider_status,
      last_provider_event_id = p_event_id,
      provider_event_timestamp = to_timestamp(p_event_timestamp),
      status = target_status,
      updated_at = now(),
      verified_at = case when target_status = 'verified' then now() else null end
  where id = changed_id;

  return jsonb_build_object('duplicate', false, 'handoff_id', changed_id, 'status', target_status);
end;
$$;

revoke all on function public.process_didit_sandbox_webhook(uuid, uuid, uuid, text, text, uuid, bigint) from public, anon, authenticated;
grant execute on function public.process_didit_sandbox_webhook(uuid, uuid, uuid, text, text, uuid, bigint) to service_role;
