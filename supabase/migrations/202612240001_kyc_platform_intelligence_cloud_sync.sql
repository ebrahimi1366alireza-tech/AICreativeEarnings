create table if not exists public.kyc_platform_intelligence (
  owner_id uuid not null references auth.users(id) on delete cascade,
  record_id text not null check (char_length(record_id) between 1 and 120),
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (owner_id, record_id)
);

create table if not exists public.kyc_user_context (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  residence_country char(2) not null check (residence_country ~ '^[A-Z]{2}$'),
  citizenship_country char(2) not null check (citizenship_country ~ '^[A-Z]{2}$'),
  payout_country char(2) not null check (payout_country ~ '^[A-Z]{2}$'),
  updated_at timestamptz not null default now()
);

alter table public.kyc_platform_intelligence enable row level security;
alter table public.kyc_user_context enable row level security;

drop policy if exists "Users manage own KYC platform intelligence" on public.kyc_platform_intelligence;
create policy "Users manage own KYC platform intelligence"
on public.kyc_platform_intelligence for all to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "Users manage own KYC context" on public.kyc_user_context;
create policy "Users manage own KYC context"
on public.kyc_user_context for all to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create index if not exists kyc_platform_intelligence_owner_updated_idx
on public.kyc_platform_intelligence (owner_id, updated_at desc);

-- The Data API requires explicit grants in addition to RLS.
revoke all on public.kyc_platform_intelligence from anon;
revoke all on public.kyc_user_context from anon;
grant select, insert, update, delete on public.kyc_platform_intelligence to authenticated;
grant select, insert, update, delete on public.kyc_user_context to authenticated;
