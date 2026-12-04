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
