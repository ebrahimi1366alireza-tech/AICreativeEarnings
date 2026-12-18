create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique check (char_length(token) between 40 and 4096),
  platform text not null check (platform in ('android','ios')),
  enabled boolean not null default true,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_devices_user_enabled
  on public.push_devices(user_id, enabled, last_seen_at desc);

alter table public.push_devices enable row level security;

drop policy if exists "Users read own push devices" on public.push_devices;
create policy "Users read own push devices" on public.push_devices
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users register own push devices" on public.push_devices;
create policy "Users register own push devices" on public.push_devices
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own push devices" on public.push_devices;
create policy "Users update own push devices" on public.push_devices
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users remove own push devices" on public.push_devices;
create policy "Users remove own push devices" on public.push_devices
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.push_devices to authenticated;
