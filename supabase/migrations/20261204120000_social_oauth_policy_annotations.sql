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
