# Social OAuth connection readiness

## Current implementation boundary

The app includes a server-side OAuth authorization-code flow for Instagram, Facebook, YouTube, Discord, X, TikTok, LinkedIn, Reddit, and Pinterest, plus an authenticated connection-status UI. The implementation includes signed short-lived state, one-time persisted OAuth attempts, PKCE for supported providers, server-side code exchange and profile lookup, AES-256-GCM token encryption, owner-scoped token persistence, refresh/disconnect routes, and a readiness endpoint. Telegram remains a separate bot-install flow and is not treated as generic user-account OAuth.

This means the OAuth code path is implemented, but a provider is not connected until its developer credentials are configured, its exact callback is registered with the provider, the user completes the official consent screen, the callback validates the account, and the encrypted connection record is saved. Do not report a provider as connected based only on environment setup or a visible button. No provider secret or token is returned to the browser.

Endpoints: `GET /api/social/connections` (authenticated status), `GET /api/social/connect/[provider]` (start OAuth), and `GET /api/social/callback/[provider]` (validate and persist callback).

## Provider setup matrix

| Platform | Auth model | Server environment variables | Important restrictions |
|---|---|---|---|
| Instagram | Instagram Business Login | `SOCIAL_INSTAGRAM_APP_ID`, `SOCIAL_INSTAGRAM_APP_SECRET` | Current Instagram API is oriented around professional accounts and approved business scopes; do not use retired Basic Display. |
| Facebook | Meta OAuth / Page selection | Same Meta variables | Page permissions and Page selection are separate from basic identity login. |
| YouTube | Google OAuth | `SOCIAL_GOOGLE_CLIENT_ID`, `SOCIAL_GOOGLE_CLIENT_SECRET` | Channel selection, API quota and Google OAuth verification may apply. |
| Discord | OAuth2 plus optional bot install | `SOCIAL_DISCORD_CLIENT_ID`, `SOCIAL_DISCORD_CLIENT_SECRET` | User identity OAuth is not equivalent to bot installation or permission to join/manage servers. |
| X | OAuth 2.0 authorization code + PKCE | `SOCIAL_X_CLIENT_ID`, `SOCIAL_X_CLIENT_SECRET` | API access and costs depend on the current developer plan. |
| TikTok | Login Kit OAuth | `SOCIAL_TIKTOK_CLIENT_KEY`, `SOCIAL_TIKTOK_CLIENT_SECRET` | Additional scopes and Content Posting require app approval. |
| LinkedIn | 3-legged OAuth | `SOCIAL_LINKEDIN_CLIENT_ID`, `SOCIAL_LINKEDIN_CLIENT_SECRET` | Product access determines scopes; request minimum permissions. |
| Reddit | Reddit OAuth | `SOCIAL_REDDIT_CLIENT_ID`, `SOCIAL_REDDIT_CLIENT_SECRET` | App registration and current API policy/access approval required. |
| Pinterest | OAuth authorization code | `SOCIAL_PINTEREST_APP_ID`, `SOCIAL_PINTEREST_APP_SECRET` | App access tier and granted scopes constrain capabilities. |
| Telegram | Bot install or Telegram Login, depending on use case | `SOCIAL_TELEGRAM_BOT_TOKEN` for bot-based integration | Not a generic user-account OAuth flow. Never request Telegram password, OTP, or 2FA secret. |

## Meta app credentials distinction

- Instagram Business Login uses the Instagram App ID and Instagram App Secret shown under the Instagram product's API setup / Business Login settings. These are configured as `SOCIAL_INSTAGRAM_APP_ID` and `SOCIAL_INSTAGRAM_APP_SECRET`.
- Facebook Login uses the Meta App ID and Meta App Secret from App Settings → Basic, configured as `SOCIAL_META_APP_ID` and `SOCIAL_META_APP_SECRET`.
- Do not swap these credential pairs. Register the exact callback URI for each product.

## Readiness states

- `credentials_missing`: required server-side app credentials are not configured.
- `credentials_configured_not_connected`: credentials exist, but no OAuth flow or account test has been completed.
- `manual_setup_required`: a provider-specific bot/login setup is required.
- `bot_credentials_configured_not_connected`: bot credential exists, but the user has not installed/authorized the bot.
- `connectionState` remains `disconnected` in every state until a future provider callback validates the account and persists an encrypted token.

## Remaining provider onboarding and live validation

The application-side flow listed above is already present in the repository. Remaining work is provider onboarding and end-to-end validation, not re-implementing the OAuth flow:

1. Register each provider application and its exact HTTPS callback URL.
2. Configure that provider's app ID/client ID and secret only in the server environment.
3. Complete the official consent flow with the owner's account and verify the returned provider identity, granted scopes, encrypted persistence, refresh, and disconnect.
4. Keep each provider disconnected until that end-to-end test succeeds. Credentials configured or a visible Connect button are not proof of a connection.
5. Only expose actions supported by the actual approved scopes. Every external action still requires the user's immediate approval.

## Database RPC access audit (2026-12-13)

Read-only inspection of the linked production database verified all six social OAuth RPCs: `create_social_oauth_attempt`, `consume_social_oauth_attempt`, `save_social_connection`, `disconnect_social_connection`, `get_social_connection_tokens`, and `update_social_connection_tokens`.

- All six functions are `SECURITY DEFINER`, use `search_path=public, pg_temp`, and include an `auth.uid()` guard. Mutating/look-up operations scope rows to `owner_id = auth.uid()`; the create operation derives `owner_id` from `auth.uid()` rather than accepting an owner ID from the caller.
- `anon` has no EXECUTE privilege on these RPCs. `authenticated` has EXECUTE because the app's server routes call them with the signed-in user's JWT; this is intentional owner-scoped access, not an anonymous/public grant.
- Authenticated clients have no direct SELECT privilege on the OAuth-attempt table and no column SELECT privilege on access/refresh token ciphertext. The social-connections table exposes only the explicitly granted metadata columns, protected by owner RLS. Service-role access remains server-side.
- Production snapshot at audit time: one Auth user, zero social-connection rows, and zero OAuth-attempt rows. A second real account was not available for a live cross-user isolation test. No OAuth provider was activated or connected during this audit.
- Supabase Security Advisor reports six warnings because authenticated users can invoke these `SECURITY DEFINER` RPCs. The warning is recorded rather than suppressed: the functions are intentionally authenticated RPC endpoints and their owner checks were verified in the live definitions. Reassess if the RPC contract changes or if server-only access is adopted.
- Other current Security Advisor findings (public-schema `pg_net` extension and disabled leaked-password protection) are separate project-wide findings, not caused by the social OAuth RPCs.

The RPC grant/auth audit is verified at the permission and function-definition level, with live multi-user isolation still unverified.

## Security rules

- No passwords, OTPs, cookies, recovery codes, or user session tokens are collected.
- No provider client secret is exposed via `NEXT_PUBLIC_*` or API responses.
- No token is stored in localStorage, encrypted workspace backup, or generic workspace snapshot.
- No automatic follow, like, join, comment, repost, publish, or proof submission.
