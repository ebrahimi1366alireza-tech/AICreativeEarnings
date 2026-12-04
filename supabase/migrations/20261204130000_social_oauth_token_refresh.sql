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
