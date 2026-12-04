comment on table public.social_connections is
  'Server-managed social provider connections. OAuth tokens are stored only as authenticated ciphertext envelopes; browser clients can read metadata only.';
comment on table public.social_oauth_attempts is
  'Short-lived, single-use OAuth attempts. Server-only access; PKCE verifier stored encrypted.';

comment on policy "Users can read their own social connection metadata" on public.social_connections is
  'Owner-scoped metadata policy. Encrypted token columns remain inaccessible to browser roles.';
comment on policy "Deny direct client access to OAuth attempts" on public.social_oauth_attempts is
  'OAuth state and PKCE attempts are accessible only through owner-checked server functions.';

comment on function public.create_social_oauth_attempt(text,text,jsonb) is
  'Creates a short-lived OAuth attempt for auth.uid(); the raw state nonce is never stored.';
comment on function public.consume_social_oauth_attempt(text,text) is
  'Atomically consumes a single-use, unexpired OAuth attempt belonging to auth.uid().';
comment on function public.save_social_connection(text,text,text,text[],jsonb,jsonb,timestamptz,timestamptz) is
  'Stores AES-256-GCM token envelopes for auth.uid() after validating the ciphertext envelope shape.';
comment on function public.disconnect_social_connection(text,text) is
  'Revokes an owner-scoped social connection and clears encrypted access and refresh tokens.';
