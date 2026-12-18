# Browser-playable game tasks: foundation

## Scope

Prepare a separate opportunity stream for paid game tasks that can be completed in a normal mobile or desktop browser. This foundation is deliberately dormant: it does not add a navigation item, expose tasks in the live feed, register a provider, or change production behavior.

## In scope

- HTML5/WebGL games playable in a browser without installing a game, APK, desktop client, extension, or companion app.
- Browser-based tournaments, skill challenges, and game-related research tasks where the reward and judging rules are explicit.
- Reward campaigns with a documented payout route, country rules, identity requirements, minimum withdrawal, fees, and task completion evidence.
- Listings with unknown requirements may enter a review queue, clearly labelled unverified. Unknown does not mean eligible.

## Hard exclusions

- Any required game/app/software installation or downloadable game client.
- Mandatory deposit, stake, paid entry, purchase, subscription, or paid membership.
- Gambling, wagering, prize pools funded by user stakes, or tasks that require risking the user's money.
- Fake engagement, bot play, multi-accounting, manipulated leaderboards, or evasion of platform/country restrictions.
- Claims of earnings based only on points, tokens, screenshots, or advertised reward pools. A real withdrawal route and its conditions must be checked.

## Required evidence before eligibility

For every provider and individual task, record source URL and check date, browser playability, whether any install/download is required, reward amount and calculation, reward funding/availability, payout method and destination, supported asset/network where relevant, minimum withdrawal, all fees, residence-country eligibility, Iranian passport acceptance, KYC/document requirements, age restrictions, task limits, and any mandatory cost.

Use these statuses: `unknown`, `review_required`, `eligible`, `ineligible`. Preserve the evidence and reason codes. Only mark a task eligible when all required checks are backed by current official evidence. Do not infer a platform-wide approval from one task.

## Implementation boundary

- `lib/browser-game-tasks.mjs` defines the stream identifier, normalized record shape, and conservative eligibility assessment.
- `tests/browser-game-tasks.test.mjs` tests hard exclusions and unknown-state handling.
- This module is not imported by the app, API routes, feed aggregation, navigation, or assistant worker yet.
- Later launch work must add researched provider adapters, source-specific parsing, deduplication, per-task evidence, user-visible review states, and tests before connecting the stream to discovery.
- Keep the launch separate from this groundwork. No production deploy or merge is authorized by this change.
