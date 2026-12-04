create or replace function public.disconnect_social_connection(
  p_provider text,
  p_provider_account_id text
)
returns table(id uuid, provider text, provider_account_id text, status text, revoked_at timestamptz)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
$function$;

revoke all on function public.disconnect_social_connection(text,text) from public, anon;
grant execute on function public.disconnect_social_connection(text,text) to authenticated, service_role;
