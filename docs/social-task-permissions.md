# Social and community task permissions

## Supported platforms

The in-app connection center lists Instagram, Facebook, YouTube, Discord, X, TikTok, LinkedIn, Reddit, Pinterest, and Telegram. The first nine have server-side OAuth adapters. Telegram remains a separate bot-install or Telegram Login integration and is not treated as generic user OAuth. Publer is a separate scheduling tool, not a substitute for direct account authorization.

## OAuth implementation status

The app now includes:
- Signed, short-lived, single-use OAuth state bound to the authenticated user and provider.
- PKCE for providers whose web authorization flow uses it.
- Server-side code exchange and profile identity validation.
- AES-256-GCM encryption for access and refresh tokens, with ciphertext bound to user and provider.
- Owner-scoped Supabase persistence, connection status, token refresh, and disconnect endpoints.
- In-app provider readiness, callback URI display, and developer-console links.

This is implementation readiness, not proof that a provider account is connected. Production OAuth remains unavailable for a provider until its developer application credentials are configured in Vercel, the exact callback URI is registered with that provider, the provider's product/scopes are approved as needed, and a real account connection succeeds. Current production infrastructure keys and the canonical base URL are configured; provider application credentials are still missing.

## Initial scopes and limitations

Initial OAuth scopes are identity/read-oriented. They do not authorize automatic follow, subscribe, like, reaction, comment, join, repost, publishing, or proof submission. Facebook identity login does not by itself grant Page access. Instagram professional-account eligibility and Meta app permissions apply. YouTube channel access is read-only. X, TikTok, LinkedIn, Reddit, and Pinterest capabilities depend on provider approval and current API access tiers.

Telegram requires a separate bot-install or Telegram Login flow for the exact intended use case. Never request Telegram passwords, OTPs, 2FA secrets, browser cookies, recovery codes, or session tokens.

## Task categories

- Follow / Subscribe
- Join a Telegram channel, Discord server, or other community
- Like / Reaction
- Comment / Reply
- Share / Repost
- Publish a post or video
- Community engagement and ambassador programs
- Referral campaigns and marketing bounties

## Permission boundaries

The onboarding form records the user's selected platforms, task categories, proof-preparation preference, and proof-submission preference. These selections are preferences, not OAuth tokens and not blanket authorization to act.

Every external action must have its own user approval immediately before execution. This includes following, joining, liking, commenting, sharing, publishing, and submitting proof. Assistants must not perform fake engagement, spam, or actions prohibited by the destination platform.

## Storage and security

Preferences are stored in the authenticated workspace snapshot and included in encrypted user backups. OAuth token ciphertext is stored in dedicated Supabase columns and is never placed in browser storage, workspace backups, analytics, or logs. The encryption key and provider secrets remain server-only. Users can read only their own non-secret connection metadata.

## Not implemented

- Provider-specific write scopes and social publishing.
- Automated follow, join, like, comment, share, publish, or proof submission.
- Publer API integration.
- Platform-side task completion verification.

A connected identity is not equivalent to permission to automate a task. Capabilities must be checked against the actual scopes returned by the provider.
