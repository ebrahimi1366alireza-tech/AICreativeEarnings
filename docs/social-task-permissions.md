# Social and community task permissions

## Supported platforms

The onboarding catalogue covers ten platforms: Instagram, YouTube, Telegram, Discord, X, TikTok, Facebook, LinkedIn, Reddit, and Pinterest. Publer is a separate scheduling tool, not a substitute for direct account authorization. Selecting a platform records interest only; it does not connect an account.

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

## Account connection status

An account must remain marked disconnected until an official OAuth flow or another explicitly permitted integration has been implemented, credentials have been configured securely, and a real connection test has succeeded. Never request or store account passwords, one-time codes, browser cookies, recovery codes, or session tokens.

Platform API access varies by provider and task type. Do not claim that a task can be automated merely because its platform is selected in onboarding.

## Storage

Preferences are stored in the authenticated workspace snapshot and included in encrypted user backups. The server validates platform and action identifiers against explicit allowlists. Older workspace snapshots and backups without this optional field remain valid.

## Not implemented in this phase

- OAuth client registration or token exchange for any social platform
- Verified live account connection for any of the ten platforms
- Platform-specific capabilities beyond the scopes actually approved by each provider
- Automatic follow, join, like, comment, share, publish, or proof submission
- Publer API integration
- Platform-side task completion verification

These remain separate implementation steps and require official provider access and successful tests.
