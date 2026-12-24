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
