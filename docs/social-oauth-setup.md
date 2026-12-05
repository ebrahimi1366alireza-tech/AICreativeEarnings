# Social account OAuth setup

The application has server-side OAuth handlers for Instagram, TikTok, and YouTube. OAuth state is single-use and stored as a hash in Supabase. TikTok uses PKCE. Access and refresh tokens are encrypted with AES-256-GCM before being saved through owner-scoped Supabase RPCs. The browser receives account metadata only.

## Required Vercel environment variables

Set these as **Sensitive** variables for Production and Preview:

- `SOCIAL_TOKEN_ENCRYPTION_KEY`: already provisioned as a 32-byte hexadecimal key. Do not rotate it after connections are saved unless tokens are re-encrypted.
- `META_APP_ID` and `META_APP_SECRET`: Meta developer app credentials.
- `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET`: TikTok developer app credentials.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: Google OAuth web-client credentials. The client ID is already present; verify the secret is configured.

Existing public configuration:

- `SOCIAL_OAUTH_BASE_URL=https://ai-creative-earnings.vercel.app`
- `SOCIAL_META_GRAPH_VERSION=v27.0`
- `GOOGLE_REDIRECT_URI` must equal the YouTube callback below.

## Provider callback URLs

Register the exact callback URL with each provider:

- Meta / Instagram: `https://ai-creative-earnings.vercel.app/api/social/callback/instagram`
- Meta / Facebook Page: `https://ai-creative-earnings.vercel.app/api/social/callback/facebook`
- TikTok: `https://ai-creative-earnings.vercel.app/api/social/callback/tiktok`
- Google / YouTube: `https://ai-creative-earnings.vercel.app/api/social/callback/youtube`

Preview branch uses a separate trusted origin and Google redirect URI, so OAuth state cookies stay on the same host during testing. Register these preview callbacks as well if you want to test connections before production:

- Meta / Instagram preview: `https://ai-creative-earnings-git-integrations-social-o-510524-alireza58.vercel.app/api/social/callback/instagram`
- Meta / Facebook Page preview: `https://ai-creative-earnings-git-integrations-social-o-510524-alireza58.vercel.app/api/social/callback/facebook`
- TikTok preview: `https://ai-creative-earnings-git-integrations-social-o-510524-alireza58.vercel.app/api/social/callback/tiktok`
- Google / YouTube preview: `https://ai-creative-earnings-git-integrations-social-o-510524-alireza58.vercel.app/api/social/callback/youtube`

## Requested scopes

- Instagram: `instagram_basic`, `pages_show_list`, `pages_read_engagement`. The Instagram account must be Professional and linked to a Facebook Page.
- Facebook Page: `pages_show_list`, `pages_read_engagement`. The Meta account must have access to at least one Page.
- TikTok: `user.info.basic`. Video publishing is intentionally not requested.
- YouTube: `openid`, `email`, `profile`, `youtube.readonly`. Upload/publishing scope is intentionally not requested.

Provider app review, redirect URI registration, account eligibility, and provider-issued credentials are external requirements. A provider is shown as unavailable until its required server credentials exist. Never paste client secrets or OAuth tokens into chat or frontend code.

## Database

The live Supabase project already contains `social_connections`, `social_oauth_attempts`, and the owner-scoped RPCs `create_social_oauth_attempt`, `consume_social_oauth_attempt`, `save_social_connection`, and `disconnect_social_connection`. A new `list_social_connections` RPC returns only owner-scoped, non-secret metadata because authenticated users have no direct table access. The OAuth API uses these tables and functions. Do not create a second `social_accounts` table.


## Current integration branch

The isolated integration branch is `integrations/social-oauth-parallel-v2`. Its preview-only trusted origin and Google callback environment variables have been added in Vercel. The production origin is unchanged.

The app currently requests read-only access only. Meta user tokens are exchanged for long-lived tokens; where a Facebook Page is selected, the page-scoped token is encrypted for future permitted Page API use. No content is published and no messages or ads are accessed.

## Credentials still required before live OAuth

The current Vercel project environment listing contains the Google client ID, but does not list `GOOGLE_CLIENT_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `TIKTOK_CLIENT_KEY`, or `TIKTOK_CLIENT_SECRET`. Add the credentials from the respective developer consoles as Sensitive environment variables for Production and Preview. Do not put them in source control or chat. Until those credentials are present, the corresponding connection buttons correctly remain disabled.
