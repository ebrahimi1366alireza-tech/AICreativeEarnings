grant select (
  provider,
  provider_account_id,
  account_label,
  scopes,
  status,
  connected_at,
  token_expires_at
) on public.social_connections to authenticated;

create or replace function public.list_social_connections()
returns table (
  provider text,
  provider_account_id text,
  account_label text,
  scopes text[],
  status text,
  connected_at timestamptz,
  token_expires_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    connection.provider,
    connection.provider_account_id,
    connection.account_label,
    connection.scopes,
    connection.status,
    connection.connected_at,
    connection.token_expires_at
  from public.social_connections as connection
  order by connection.connected_at desc;
$$;

revoke all on function public.list_social_connections() from public, anon;
grant execute on function public.list_social_connections() to authenticated;

comment on function public.list_social_connections() is
  'Returns only metadata columns under the caller role and social_connections owner RLS policy; encrypted token columns are not granted to browser roles.';
