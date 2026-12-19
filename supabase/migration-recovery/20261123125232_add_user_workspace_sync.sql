create table if not exists public.workspace_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.workspace_state enable row level security;
drop policy if exists "Users manage own workspace state" on public.workspace_state;
create policy "Users manage own workspace state"
on public.workspace_state
for all
to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
grant usage on schema public to authenticated;
grant select, insert, update on public.workspace_state to authenticated;
