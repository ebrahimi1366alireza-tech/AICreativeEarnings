-- Consolidated, idempotent social OAuth schema and owner-scoped RPCs.
-- This migration also reasserts the existing production schema safely.


-- ===== supabase/migrations/20261204090000_social_oauth_storage.sql =====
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
drop policy if exists "Users can read their own social connection metadata" on public.social_connections;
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


-- ===== supabase/migrations/20261204100000_social_oauth_owner_scoped_rpcs.sql =====
-- Expose only owner-scoped OAuth operations through SECURITY DEFINER RPCs.
-- Encrypted token columns and short-lived OAuth attempts are never directly readable or writable by browser roles.

revoke all on table public.social_connections from anon, authenticated, public;
grant select (
  id, owner_id, provider, provider_account_id, account_label, scopes, status,
  connected_at, token_expires_at, last_refreshed_at, revoked_at, last_error_code,
  created_at, updated_at
) on table public.social_connections to authenticated;
grant all on table public.social_connections to service_role;

revoke all on table public.social_oauth_attempts from anon, authenticated, public;
grant all on table public.social_oauth_attempts to service_role;

create or replace function public.create_social_oauth_attempt(
  p_provider text,
  p_state_nonce_hash text,
  p_encrypted_pkce_verifier jsonb default null
)
returns table(id uuid, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  return query
    insert into public.social_oauth_attempts(owner_id, provider, state_nonce_hash, encrypted_pkce_verifier)
    values (auth.uid(), p_provider, p_state_nonce_hash, p_encrypted_pkce_verifier)
    returning social_oauth_attempts.id, social_oauth_attempts.expires_at;
end;
$$;

create or replace function public.consume_social_oauth_attempt(
  p_provider text,
  p_state_nonce_hash text
)
returns table(id uuid, owner_id uuid, provider text, encrypted_pkce_verifier jsonb)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  return query
    update public.social_oauth_attempts as attempt
       set consumed_at = now()
     where attempt.owner_id = auth.uid()
       and attempt.provider = p_provider
       and attempt.state_nonce_hash = p_state_nonce_hash
       and attempt.consumed_at is null
       and attempt.expires_at > now()
    returning attempt.id, attempt.owner_id, attempt.provider, attempt.encrypted_pkce_verifier;
end;
$$;

create or replace function public.save_social_connection(
  p_provider text,
  p_provider_account_id text,
  p_account_label text,
  p_scopes text[],
  p_access_token_encrypted jsonb,
  p_refresh_token_encrypted jsonb default null,
  p_token_expires_at timestamptz default null,
  p_refresh_token_expires_at timestamptz default null
)
returns table(
  id uuid, provider text, provider_account_id text, account_label text,
  scopes text[], status text, connected_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_provider_account_id is null or length(p_provider_account_id) < 1 or length(p_provider_account_id) > 256 then
    raise exception 'invalid_provider_account';
  end if;
  if p_access_token_encrypted is null
     or p_access_token_encrypted->>'algorithm' <> 'aes-256-gcm'
     or p_access_token_encrypted->>'version' <> '1'
     or p_access_token_encrypted->>'iv' is null
     or p_access_token_encrypted->>'ciphertext' is null
     or p_access_token_encrypted->>'tag' is null then
    raise exception 'invalid_encrypted_access_token';
  end if;
  if p_refresh_token_encrypted is not null and (
     p_refresh_token_encrypted->>'algorithm' <> 'aes-256-gcm'
     or p_refresh_token_encrypted->>'version' <> '1'
     or p_refresh_token_encrypted->>'iv' is null
     or p_refresh_token_encrypted->>'ciphertext' is null
     or p_refresh_token_encrypted->>'tag' is null
  ) then
    raise exception 'invalid_encrypted_refresh_token';
  end if;

  return query
    insert into public.social_connections(
      owner_id, provider, provider_account_id, account_label, scopes, status,
      access_token_encrypted, refresh_token_encrypted, token_expires_at,
      refresh_token_expires_at, connected_at, updated_at, revoked_at, last_error_code
    )
    values (
      auth.uid(), p_provider, p_provider_account_id, left(p_account_label, 200),
      coalesce(p_scopes, '{}'::text[]), 'connected',
      p_access_token_encrypted, p_refresh_token_encrypted, p_token_expires_at,
      p_refresh_token_expires_at, now(), now(), null, null
    )
    on conflict (owner_id, provider, provider_account_id)
    do update set
      account_label = excluded.account_label,
      scopes = excluded.scopes,
      status = 'connected',
      access_token_encrypted = excluded.access_token_encrypted,
      refresh_token_encrypted = coalesce(excluded.refresh_token_encrypted, public.social_connections.refresh_token_encrypted),
      token_expires_at = excluded.token_expires_at,
      refresh_token_expires_at = coalesce(excluded.refresh_token_expires_at, public.social_connections.refresh_token_expires_at),
      connected_at = now(),
      updated_at = now(),
      revoked_at = null,
      last_error_code = null
    returning social_connections.id, social_connections.provider,
      social_connections.provider_account_id, social_connections.account_label,
      social_connections.scopes, social_connections.status, social_connections.connected_at;
end;
$$;

revoke all on function public.create_social_oauth_attempt(text, text, jsonb) from public, anon;
revoke all on function public.consume_social_oauth_attempt(text, text) from public, anon;
revoke all on function public.save_social_connection(text, text, text, text[], jsonb, jsonb, timestamptz, timestamptz) from public, anon;
grant execute on function public.create_social_oauth_attempt(text, text, jsonb) to authenticated;
grant execute on function public.consume_social_oauth_attempt(text, text) to authenticated;
grant execute on function public.save_social_connection(text, text, text, text[], jsonb, jsonb, timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';


-- ===== supabase/migrations/20261204110000_social_oauth_disconnect.sql =====
create or replace function public.disconnect_social_connection(
  p_provider text,
  p_provider_account_id text
)
returns table(id uuid, provider text, provider_account_id text, status text, revoked_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  return query
    update public.social_connections as connection
       set status = 'revoked',
           access_token_encrypted = null,
           refresh_token_encrypted = null,
           revoked_at = now(),
           updated_at = now(),
           last_error_code = null
     where connection.owner_id = auth.uid()
       and connection.provider = p_provider
       and connection.provider_account_id = p_provider_account_id
    returning connection.id, connection.provider, connection.provider_account_id,
      connection.status, connection.revoked_at;
end;
$$;

revoke all on function public.disconnect_social_connection(text, text) from public, anon;
grant execute on function public.disconnect_social_connection(text, text) to authenticated;
notify pgrst, 'reload schema';


-- ===== supabase/migrations/20261204120000_social_oauth_policy_annotations.sql =====
-- Explicitly document that browser roles have no direct access to OAuth attempts.
drop policy if exists "Deny direct client access to OAuth attempts" on public.social_oauth_attempts;
create policy "Deny direct client access to OAuth attempts"
  on public.social_oauth_attempts
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on function public.create_social_oauth_attempt(text, text, jsonb)
  is 'Intentional owner-scoped SECURITY DEFINER RPC. auth.uid() supplies owner_id; direct table access remains denied.';
comment on function public.consume_social_oauth_attempt(text, text)
  is 'Intentional owner-scoped SECURITY DEFINER RPC. Atomically consumes only the caller own unexpired OAuth attempt.';
comment on function public.save_social_connection(text, text, text, text[], jsonb, jsonb, timestamptz, timestamptz)
  is 'Intentional owner-scoped SECURITY DEFINER RPC. Stores only AES-GCM envelopes for the authenticated owner.';
comment on function public.disconnect_social_connection(text, text)
  is 'Intentional owner-scoped SECURITY DEFINER RPC. Clears only the authenticated owner own encrypted token copies.';


-- ===== supabase/migrations/20261204130000_social_oauth_token_refresh.sql =====
-- Server-only token retrieval and refresh persistence. Ciphertext is returned only to an authenticated caller;
-- the AES key remains exclusively in the server environment and is never exposed by these RPCs.
create or replace function public.get_social_connection_tokens(p_provider text)
returns table(
  provider text,
  provider_account_id text,
  account_label text,
  scopes text[],
  status text,
  access_token_encrypted jsonb,
  refresh_token_encrypted jsonb,
  token_expires_at timestamptz,
  refresh_token_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query
    select c.provider, c.provider_account_id, c.account_label, c.scopes, c.status,
           c.access_token_encrypted, c.refresh_token_encrypted,
           c.token_expires_at, c.refresh_token_expires_at
      from public.social_connections c
     where c.owner_id = auth.uid()
       and c.provider = p_provider
       and c.status in ('connected','reauthorization_required')
     order by c.updated_at desc
     limit 1;
end;
$$;

create or replace function public.update_social_connection_tokens(
  p_provider text,
  p_provider_account_id text,
  p_access_token_encrypted jsonb,
  p_refresh_token_encrypted jsonb,
  p_token_expires_at timestamptz,
  p_refresh_token_expires_at timestamptz
)
returns table(provider text, provider_account_id text, status text, token_expires_at timestamptz, last_refreshed_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_access_token_encrypted is null
     or p_access_token_encrypted->>'algorithm' <> 'aes-256-gcm'
     or p_access_token_encrypted->>'version' <> '1'
     or p_access_token_encrypted->>'iv' is null
     or p_access_token_encrypted->>'ciphertext' is null
     or p_access_token_encrypted->>'tag' is null then
    raise exception 'invalid_encrypted_access_token';
  end if;
  if p_refresh_token_encrypted is not null and (
     p_refresh_token_encrypted->>'algorithm' <> 'aes-256-gcm'
     or p_refresh_token_encrypted->>'version' <> '1'
     or p_refresh_token_encrypted->>'iv' is null
     or p_refresh_token_encrypted->>'ciphertext' is null
     or p_refresh_token_encrypted->>'tag' is null
  ) then raise exception 'invalid_encrypted_refresh_token'; end if;
  return query
    update public.social_connections c
       set access_token_encrypted = p_access_token_encrypted,
           refresh_token_encrypted = coalesce(p_refresh_token_encrypted, c.refresh_token_encrypted),
           token_expires_at = p_token_expires_at,
           refresh_token_expires_at = coalesce(p_refresh_token_expires_at, c.refresh_token_expires_at),
           status = 'connected',
           last_refreshed_at = now(),
           last_error_code = null,
           updated_at = now()
     where c.owner_id = auth.uid()
       and c.provider = p_provider
       and c.provider_account_id = p_provider_account_id
       and c.status in ('connected','reauthorization_required')
    returning c.provider, c.provider_account_id, c.status, c.token_expires_at, c.last_refreshed_at;
end;
$$;

revoke all on function public.get_social_connection_tokens(text) from public, anon;
revoke all on function public.update_social_connection_tokens(text, text, jsonb, jsonb, timestamptz, timestamptz) from public, anon;
grant execute on function public.get_social_connection_tokens(text) to authenticated;
grant execute on function public.update_social_connection_tokens(text, text, jsonb, jsonb, timestamptz, timestamptz) to authenticated;
notify pgrst, 'reload schema';

