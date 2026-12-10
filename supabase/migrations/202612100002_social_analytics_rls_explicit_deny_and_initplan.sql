drop policy if exists "Users can read their own social connection metadata" on public.social_connections;
create policy "Users can read their own social connection metadata"
  on public.social_connections
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Deny direct client access to social analytics daily" on public.social_analytics_daily;
create policy "Deny direct client access to social analytics daily"
  on public.social_analytics_daily
  for all
  to anon, authenticated
  using (false)
  with check (false);
