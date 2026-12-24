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

  if current_status in ('verified', 'rejected', 'expired') then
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
