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

## Required next implementation phase

1. Register the application and exact HTTPS callback URLs with each provider.
2. Implement provider-specific state validation, PKCE where required, strict redirect allowlists, and one-time authorization codes.
3. Exchange codes server-side only and validate provider identity.
4. Encrypt access and refresh tokens with a server-only key before persistence; never place tokens in workspace JSON/localStorage.
5. Store per-user connections in a dedicated RLS-protected table. Users may read their own status; token ciphertext is accessible only to trusted server code.
6. Add revocation/disconnect and token refresh handling, then verify each provider with a real test account.
7. Only expose actions supported by the actual approved scopes. Every external action still requires the user's immediate approval.

## Security rules

- No passwords, OTPs, cookies, recovery codes, or user session tokens are collected.
- No provider client secret is exposed via `NEXT_PUBLIC_*` or API responses.
- No token is stored in localStorage, encrypted workspace backup, or generic workspace snapshot.
- No automatic follow, like, join, comment, repost, publish, or proof submission.
