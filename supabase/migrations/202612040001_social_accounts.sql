create table if not exists public.social_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('instagram','tiktok','youtube')),
  provider_account_id text not null,
  account_name text not null default '',
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  granted_scopes text[] not null default '{}',
  token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.social_accounts enable row level security;
revoke all on public.social_accounts from anon;
grant select, insert, update, delete on public.social_accounts to authenticated;

drop policy if exists "Users manage own social accounts" on public.social_accounts;
create policy "Users manage own social accounts"
  on public.social_accounts for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

comment on table public.social_accounts is 'OAuth connections owned by each user. Access and refresh tokens are encrypted by the application before storage; never expose encrypted token columns to client queries.';
