begin;

alter table public.human_verification_handoffs
  add column if not exists provider text not null default 'manual',
  add column if not exists didit_session_id uuid,
  add column if not exists didit_vendor_reference uuid,
  add column if not exists didit_environment text,
  add column if not exists provider_status text,
  add column if not exists last_provider_event_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.human_verification_handoffs'::regclass and conname='human_verification_handoffs_provider_check') then
    alter table public.human_verification_handoffs add constraint human_verification_handoffs_provider_check check (provider in ('manual','didit'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.human_verification_handoffs'::regclass and conname='human_verification_handoffs_didit_environment_check') then
    alter table public.human_verification_handoffs add constraint human_verification_handoffs_didit_environment_check check (didit_environment is null or didit_environment in ('sandbox','live'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.human_verification_handoffs'::regclass and conname='human_verification_handoffs_didit_session_provider_check') then
    alter table public.human_verification_handoffs add constraint human_verification_handoffs_didit_session_provider_check
      check ((provider = 'didit' and didit_session_id is not null and didit_vendor_reference is not null and didit_environment is not null)
          or (provider = 'manual' and didit_session_id is null and didit_vendor_reference is null and didit_environment is null));
  end if;
end $$;

create unique index if not exists human_verification_handoffs_didit_session_uq on public.human_verification_handoffs(didit_session_id) where didit_session_id is not null;
create index if not exists human_verification_handoffs_didit_vendor_ref_idx on public.human_verification_handoffs(didit_vendor_reference) where didit_vendor_reference is not null;

create table if not exists public.didit_webhook_events (
  event_id uuid primary key,
  session_id uuid,
  webhook_type text not null check (char_length(webhook_type) between 1 and 80),
  provider_status text,
  environment text check (environment is null or environment in ('sandbox','live')),
  received_at timestamptz not null default now()
);
alter table public.didit_webhook_events enable row level security;
revoke all on table public.didit_webhook_events from public, anon, authenticated;
grant all on table public.didit_webhook_events to service_role;

grant insert (provider, didit_session_id, didit_vendor_reference, didit_environment, provider_status, owner_id, action_type, title, description, provider_url, platform, opportunity_id, status, expires_at)
  on public.human_verification_handoffs to authenticated;

commit;
