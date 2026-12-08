create table if not exists public.human_verification_handoffs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null check (action_type in (
    'gmail_login_or_google_consent','passport_upload_or_scan','face_liveness',
    'kyc_identity_details','kyc_address_proof','captcha','legal_consent',
    'permission_consent','final_confirmation','other_human_action'
  )),
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '' check (char_length(description) <= 1000),
  provider_url text not null check (provider_url ~ '^https://'),
  status text not null default 'pending_user' check (status in (
    'pending_user','notified','opened','user_marked_complete','verified',
    'rejected','expired','needs_review'
  )),
  opportunity_id text,
  platform text,
  expires_at timestamptz,
  notification_sent_at timestamptz,
  user_completed_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists human_verification_handoffs_owner_status_created
  on public.human_verification_handoffs(owner_id, status, created_at desc);
alter table public.human_verification_handoffs enable row level security;
drop policy if exists "Users read own verification handoffs" on public.human_verification_handoffs;
create policy "Users read own verification handoffs" on public.human_verification_handoffs
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists "Users create own verification handoffs" on public.human_verification_handoffs;
create policy "Users create own verification handoffs" on public.human_verification_handoffs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists "Users update own verification handoffs" on public.human_verification_handoffs;
create policy "Users update own verification handoffs" on public.human_verification_handoffs
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
grant select, insert, update on public.human_verification_handoffs to authenticated;
