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
security definer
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
  where connection.owner_id = auth.uid()
  order by connection.connected_at desc;
$$;

revoke all on function public.list_social_connections() from public, anon;
grant execute on function public.list_social_connections() to authenticated;

comment on function public.list_social_connections() is
  'Returns only non-secret social connection metadata for auth.uid(); encrypted token columns are never exposed through this RPC.';
