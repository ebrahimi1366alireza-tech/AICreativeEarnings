create table if not exists public.assistant_consents (
  user_id uuid not null references auth.users(id) on delete cascade,
  assistant_id text not null check (assistant_id in ('opportunity_triage','creative_production','quality_review','delivery_preparation','earnings_audit')),
  granted boolean not null default false,
  granted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, assistant_id),
  constraint assistant_consents_grant_timestamp check ((granted = true and granted_at is not null) or (granted = false and granted_at is null))
);
alter table public.assistant_consents enable row level security;
drop policy if exists "Users read own assistant consents" on public.assistant_consents;
create policy "Users read own assistant consents" on public.assistant_consents for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users insert own assistant consents" on public.assistant_consents;
create policy "Users insert own assistant consents" on public.assistant_consents for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own assistant consents" on public.assistant_consents;
create policy "Users update own assistant consents" on public.assistant_consents for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.assistant_consents to authenticated;
