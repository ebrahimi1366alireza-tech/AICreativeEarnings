create table if not exists public.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios','android','web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists device_push_tokens_owner on public.device_push_tokens(owner_id);
alter table public.device_push_tokens enable row level security;
drop policy if exists "Users read own push tokens" on public.device_push_tokens;
create policy "Users read own push tokens" on public.device_push_tokens for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists "Users manage own push tokens" on public.device_push_tokens;
create policy "Users manage own push tokens" on public.device_push_tokens for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.device_push_tokens to authenticated;
