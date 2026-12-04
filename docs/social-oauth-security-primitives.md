# Social OAuth security and connection flow

The social connection backend now includes the provider-independent security layer, provider adapters, and authenticated connect/callback routes.

## Security

- OAuth state is HMAC-SHA256 signed, bound to one provider and one authenticated user, and expires after ten minutes.
- State nonces are hashed before storage and consumed with a single conditional database update, preventing callback replay.
- PKCE uses S256 for providers that support it in the web authorization-code flow.
- Access tokens, refresh tokens, and PKCE verifiers are encrypted with AES-256-GCM. Authenticated additional data binds ciphertext to the user and provider.
- The encryption key must be a base64-encoded 32-byte key. The state secret must contain at least 32 bytes.
- Callback and redirect URIs use SOCIAL_OAUTH_BASE_URL, a fixed HTTPS origin, rather than a request Host header.
- Supabase stores connection metadata in an RLS-protected table. Authenticated users can read only their own non-secret metadata. Encrypted token columns and OAuth attempt rows are not directly readable or writable by browser roles.
- Three SECURITY DEFINER RPCs perform owner-scoped attempt creation, one-time consumption, and encrypted connection persistence. Each uses auth.uid(); the OAuth flow does not require exposing a service-role key to this feature.
- Tokens never enter browser storage, workspace backups, logs, analytics, or API responses.

## Provider adapters

Provider-specific authorization, token exchange, and profile lookup are implemented for Instagram, Facebook, YouTube/Google, Discord, X, TikTok, LinkedIn, Reddit, and Pinterest. Initial scopes are limited to identity or read-oriented access. Connecting an account does not perform follows, likes, comments, joins, reposts, publishing, or submissions.

Telegram is intentionally not treated as generic user OAuth. Its bot installation or Telegram Login flow must be implemented separately for the exact use case.

## Required server configuration

- SOCIAL_OAUTH_BASE_URL: trusted application origin, with no path or query string.
- SOCIAL_OAUTH_STATE_SECRET: at least 32 random bytes.
- SOCIAL_TOKEN_ENCRYPTION_KEY: base64-encoded 32 random bytes.
- Provider-specific client ID/key and client secret, registered with the provider.
- SOCIAL_META_GRAPH_VERSION for Meta integrations.
- Existing NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.

Provider credentials must be configured only in Vercel server environment settings. Never paste secrets into chat or commit them. The provider app must register the exact callback URI shown in the registry. Some providers require app review, approved scopes, or a specific API access tier before real accounts can connect.

## Remaining external prerequisites

The code cannot create developer applications or obtain provider approval on the user's behalf. Real OAuth tests require the corresponding provider credentials and registered callback URLs. Token refresh/revocation and permission-specific social actions remain separate follow-up work; no external social action is run automatically.


## Callback URLs to register

For the production origin configured in Vercel, register these exact redirect URIs in each provider developer console:

- Instagram: /api/social/callback/instagram
- Facebook: /api/social/callback/facebook
- Google/YouTube: /api/social/callback/youtube
- Discord: /api/social/callback/discord
- X: /api/social/callback/x
- TikTok: /api/social/callback/tiktok
- LinkedIn: /api/social/callback/linkedin
- Reddit: /api/social/callback/reddit
- Pinterest: /api/social/callback/pinterest

Prepend the exact value of SOCIAL_OAUTH_BASE_URL. Do not register the preview hostname. Telegram has no generic OAuth callback in this implementation.


## Initial provider scopes

| Provider | Initial scopes | Notes |
|---|---|---|
| Instagram | instagram_business_basic | Instagram Login for professional accounts; product and account eligibility apply. |
| Facebook | public_profile, email | Facebook Page access is not included in this first identity-only connection. |
| YouTube | openid, email, profile, youtube.readonly | Enable YouTube Data API in the Google Cloud project. |
| Discord | identify, email | Does not install a bot or join a guild. |
| X | users.read, tweet.read, offline.access | Read-oriented access; API tier and pricing still apply. |
| TikTok | user.info.basic | Add Login Kit for Web and register the production redirect URI. |
| LinkedIn | openid, profile, email | Requires the relevant OpenID Connect sign-in product. |
| Reddit | identity | Confirm the current Developer Platform registration and API access rules before launch. |
| Pinterest | user_accounts:read | Account identity only; no pin creation or management. |
| Telegram | Not generic OAuth | Bot install or Telegram Login requires a separate flow. |

Write scopes are deliberately excluded from the initial connection. They must be added only after provider approval and only for a specific user-approved action.


OAuth initiation is enabled only when the current request origin exactly matches SOCIAL_OAUTH_BASE_URL. Preview and alternate Vercel hostnames intentionally do not show the connect action, so the OAuth cookie and callback stay on the same canonical domain.
