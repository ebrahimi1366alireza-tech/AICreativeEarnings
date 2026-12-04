-- Social OAuth persistence: metadata readable by owner, all writes server-only.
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

create index if not exists social_connections_owner_provider_idx
  on public.social_connections(owner_id, provider, status);

alter table public.social_connections enable row level security;
revoke all on table public.social_connections from anon, authenticated;
grant select on table public.social_connections to authenticated;
create policy "Users can read their own social connection metadata"
  on public.social_connections for select to authenticated
  using (auth.uid() = owner_id);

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

create index if not exists social_oauth_attempts_owner_expiry_idx
  on public.social_oauth_attempts(owner_id, expires_at);

alter table public.social_oauth_attempts enable row level security;
revoke all on table public.social_oauth_attempts from anon, authenticated;
revoke all on table public.social_oauth_attempts from public;

revoke all on table public.social_connections from public;
grant all on table public.social_connections to service_role;
grant all on table public.social_oauth_attempts to service_role;

comment on table public.social_connections is 'Server-managed social provider connections. OAuth tokens are stored only as authenticated ciphertext envelopes; browser clients can read metadata only.';
comment on column public.social_connections.access_token_encrypted is 'AES-256-GCM ciphertext envelope; never store plaintext OAuth tokens.';
comment on column public.social_connections.refresh_token_encrypted is 'AES-256-GCM ciphertext envelope; never store plaintext OAuth tokens.';
comment on table public.social_oauth_attempts is 'Short-lived, single-use OAuth attempts. Server-only access; PKCE verifier stored encrypted.';
