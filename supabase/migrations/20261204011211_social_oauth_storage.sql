create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('instagram','facebook','youtube','discord','x','tiktok','linkedin','reddit','pinterest','telegram')),
  provider_account_id text,
  account_label text,
  scopes text[] not null default '{}',
  status text not null default 'connected' check (status in ('connected','reauthorization_required','revoked','error')),
  access_token_encrypted jsonb,
  refresh_token_encrypted jsonb,
  token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  last_refreshed_at timestamptz,
  revoked_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_connections_provider_account_unique unique (owner_id, provider, provider_account_id)
);

create table if not exists public.social_oauth_attempts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('instagram','facebook','youtube','discord','x','tiktok','linkedin','reddit','pinterest')),
  state_nonce_hash text not null unique check (state_nonce_hash ~ '^[0-9a-f]{64}$'),
  encrypted_pkce_verifier jsonb,
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists social_connections_owner_provider_idx
  on public.social_connections (owner_id, provider, status);
create index if not exists social_oauth_attempts_owner_expiry_idx
  on public.social_oauth_attempts (owner_id, expires_at);

alter table public.social_connections enable row level security;
alter table public.social_oauth_attempts enable row level security;

revoke all on table public.social_connections from anon, authenticated;
revoke all on table public.social_oauth_attempts from anon, authenticated;
grant all on table public.social_connections to service_role;
grant all on table public.social_oauth_attempts to service_role;

drop policy if exists "Users can read their own social connection metadata" on public.social_connections;
create policy "Users can read their own social connection metadata"
  on public.social_connections for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Deny direct client access to OAuth attempts" on public.social_oauth_attempts;
create policy "Deny direct client access to OAuth attempts"
  on public.social_oauth_attempts for all to anon, authenticated
  using (false) with check (false);
