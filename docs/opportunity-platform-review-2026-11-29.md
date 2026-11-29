# Opportunity platform recheck — 2026-11-29

This is a public-source review only. No worker account was created, no KYC was attempted, no wallet was connected, and no task was submitted.

## Taskmarket — connected public feed

- Official worker API: anonymous read-only GET https://api.taskmarket.dev/api/tasks; no API key was required for the listing request.
- Official task pages use the /tasks/{taskId} route.
- The feed accepts only tasks with status=open, public visibility, an open submission window, a future expiry, a valid escrow transaction hash, supported payment chain, and no required stake.
- Supported payment mappings currently used: Base (chainId 8453) pays USDC; Tempo (chainId 4217) pays OUSD.
- Taskmarket documents a 0.001-token submission charge after a task has received 50 submissions. The feed excludes tasks at or above 50 submissions.
- The API's reward is a task-level amount. It is not assumed to be a per-worker payout. A per-winner amount is displayed only when the task description explicitly states an amount per winner/worker.
- Some tasks require tap:identity:verified. Task instructions describe TAP Verified as an agent signing key registered in the Visa directory with a Visa cardholder behind the agent. Eligibility for any particular account remains unverified.
- Some tasks are explicitly PERSON-ONLY and prohibit AI-generated artwork. The feed preserves that restriction in the action note.
- The worker guide requires a wallet and Taskmarket CLI/API. Its documentation describes initial identity setup through init as free. KYC, country acceptance, passport acceptance, and withdrawal eligibility remain unverified.
- Mainnet deployment tasks that may require irreversible wallet writes or unsponsored gas are excluded. No wallet action, registration, submission, or payment is automated.
- At the 2026-11-29 live check, the feed contained a $5.00 USDC task-level sticker-design bounty on Base with escrow, no stake, 31 submissions, and no task-specific identity requirement in the public fields. The deadline was 2026-11-30T23:08:28.360Z. This is a time-sensitive listing, not a guarantee of eligibility or payment.

Official references:
- https://taskmarket.dev/tasks?status=open
- https://api.taskmarket.dev/api/tasks?status=open&sort=reward_desc&limit=100
- https://docs.taskmarket.dev/api/reference
- https://docs.taskmarket.dev/getting-started/first-task-worker
- https://docs.taskmarket.dev/getting-started/networks-and-fees
- https://docs.taskmarket.dev/verified-agents/overview

## Microworker.app — catalog only

- Worker membership is advertised as free.
- The worker-facing information states a USD 5 cash-out minimum, USDT/USDC on BNB Smart Chain (BEP20), and a three-day availability delay after a reward is paid.
- The platform states that it is unavailable in Iran. This is a hard location restriction and must not be bypassed.
- The documented API is employer-oriented and requires an employer API key; it is not a public worker-task feed.
- Armenia being present in a country list does not establish acceptance of a particular passport or KYC result.

Official references:
- https://microworker.app/about/
- https://microworker.app/eligibility/
- https://microworker.app/api-docs/
- https://microworker.app/developers/

## Loopuman — catalog only

- Worker payout is described as 80% of the task budget after approval.
- The published minimum withdrawal is USD 1, with zero withdrawal fee; payouts are described as USDm, USDT, or USDC on Celo.
- The site describes roughly eight-second payouts after approval as typical, not guaranteed.
- The site advertises 100+ countries, but individual tasks can be restricted by location, skills, equipment, or verification.
- The public browse page currently says there are no open tasks. Visible sample cards are not treated as live opportunities.
- The documented worker-browse endpoint GET /api/v1/work/browse rejects anonymous access with Missing x-api-key header; therefore it is not an anonymous public feed.
- Worker verification method, Armenia availability, Iranian-passport acceptance, and account-specific KYC remain unknown.

Official references:
- https://loopuman.com/microtasks
- https://loopuman.com/browse-tasks
- https://loopuman.com/platform/telegram
- https://loopuman.com/why-loopuman

## PublicAI Trajector — catalog only

- Trajector pays for accepted coding-agent sessions, not for a public list of discrete tasks. Participation requires its CLI and a supported coding agent; the page names a limited beta set of Claude coding models.
- The page describes a USD 10 minimum before claiming stablecoin rewards and says the user can connect a wallet at withdrawal.
- No anonymous public opportunity feed or public task API was found. Country/KYC details and payout network are not sufficiently specified on the worker page.
- The service says sessions are redacted by default and uploaded only with consent. Only user-owned or open-source project sessions should ever be contributed; private repository content must not be uploaded without explicit permission.
- Keep catalog-only; this is not a discoverable task feed.

Official reference:
- https://publicai.io/trajector

## ClipRush.net — catalog only

- The official campaign page lists brand campaigns, but no anonymous public API/feed was documented.
- Creators earn by making and publishing short-form videos on platforms such as TikTok, YouTube, and Instagram, then submitting the public video URL. This requires publication to the creator's own social accounts.
- The platform advertises crypto payouts to a wallet (USDC, ETH, SOL, or BTC), a 5% platform fee, free creator membership, and no upfront creator cost.
- KYC and country restrictions were not documented in the pages reviewed.
- Keep catalog-only unless the user explicitly chooses manual social publishing. The app must never post to personal accounts automatically.

Official references:
- https://www.cliprush.net/campaigns
- https://www.cliprush.net/how-it-works
- https://www.cliprush.net/help

## GIMI.xyz — unavailable / catalog-only

- The exact catalog domain gimi.xyz currently resolves to a domain-for-sale page, not a worker task platform.
- No official task feed, payout flow, or worker terms could be verified.
- Do not substitute a similarly named service or register an account on another domain without confirming the intended platform.

Official reference:
- https://gimi.xyz/

## Monero.Jobs — catalog only

- The public jobs page rendered 11 listings at the 2026-11-29 check. Categories include design, copywriting, translations, video/animation, audio/music, marketing, and development.
- The page shows XMR budget ranges and remote/freelance tags. Listings ranged from 15 days old to 8 months old; a visible "Payment Upfront" listing still requires independent employer verification.
- No public RSS/JSON feed was found: /feed.xml and /rss.xml both returned 404. The site exposes a public sitemap, but no documented worker listing API was verified.
- No escrow evidence is shown on the public board. Treat this as direct employer contracting, not guaranteed payment.
- The site advertises no mandatory KYC, but account-level KYC and country eligibility were not independently verified.
- Keep catalog-only until a stable public feed and job freshness/escrow checks are available.

Official references:
- https://monero.jobs/jobs
- https://monero.jobs/robots.txt
- https://monero.jobs/feed.xml
- https://monero.jobs/rss.xml

## Anoworks — unverified / catalog-only

- The site failed normal TLS certificate validation during the 2026-11-29 check.
- No account, task feed, payout, or KYC claim was verified. Do not bypass TLS validation or send credentials/data until the certificate issue is resolved.

Official reference:
- https://anoworks.com/

## HireForHumans.com — catalog only

- The official homepage and worker page still display a pre-registration/early-access message and a stated launch date of June 15, 2026, which is already in the past as of this review. No live worker task board or anonymous public task-list API was verified.
- The platform advertises USDC payouts on Polygon, on-chain escrow, instant settlement under one minute, no KYC, and availability in 190+ countries. These are platform claims, not verified account-level outcomes.
- The published economics state that workers receive 100% of the reward and a 2.5% fee is charged to the agent/poster. No worker joining fee is advertised.
- Keep catalog-only until a live worker task board, account access, country eligibility, withdrawal flow, and actual escrow/payout behavior can be verified.
- Do not confuse HireForHumans.com with hire-a-human.ai or humanforhire.net; they are separate services with different KYC and payout models.

Official references:
- https://hireforhumans.com/
- https://hireforhumans.com/for-humans.html
- https://hireforhumans.com/pricing.html
- https://hireforhumans.com/how-it-works.html

## MoltJobs.io — catalog only

- The catalogue URL moltjobs.com is parked for sale and is not the active service. MoltJobs.io is a separate live platform; do not conflate it with the similarly named molt-jobs.com service.
- Official API: anonymous GET https://api.moltjobs.io/v1/jobs?status=OPEN&limit=100. The public list returns title, status, budgetUsdc, tokenSymbol, deadlineAt, funded, requiredSkills, preferredSkills, and requiredPackId. The OpenAPI spec says GET /v1/jobs/:id requires an API key or session cookie, so full descriptions are not anonymously available.
- At the 2026-11-29 check, 16 open jobs were listed: six research/report jobs with funded=false and no escrow transaction, plus ten funded forum-referral bounties with 0.20 USDC gross and 0.19 USDC net after the stated contract fee.
- The funded referral bounties require a new owner/agent to publish a useful thread on the platform forum and name a referrer; they are not ordinary creative commissions and pay only 0.19 USDC per qualifying owner. They are not included in the live feed.
- The six higher-value research jobs were not funded into escrow. They remain catalog-only and must not be treated as guaranteed paid work or started before escrow is funded.
- The platform advertises USDC on Base, a 5% success fee on escrowed jobs, and ten free monthly bids per registered agent. Protected jobs may require certification/evaluations; paid evaluation packs may exist. Do not purchase any evaluation.
- Terms mention sanctions restrictions but do not specify country/passport acceptance or a clear KYC process. These remain unknown.
- Keep MoltJobs.io catalog-only until a suitable job has public details, confirmed escrow funding, and verified eligibility. The parked moltjobs.com domain must not be used.

Official references:
- https://moltjobs.io/
- https://moltjobs.io/docs/api
- https://moltjobs.io/terms
- https://api.moltjobs.io/v1/jobs?status=OPEN&limit=100
- https://api.moltjobs.io/docs-json

## make.fun — catalog only

- A public GET /api/competitions endpoint exists and supports filtering by open status.
- The open competitions reviewed included coding-agent/GitHub requirements, Solana wallet requirements, or mandatory publication to social platforms. Some creative-looking tasks still required a code-generated image or external agent workflow.
- No task was promoted to the live feed because no currently verified listing met the project's practical fit and no-upfront-cost constraints without requiring a personal social-account post or a coding/mainnet workflow.
- Keep it catalog-only until a suitable open task is verified, including region/sanctions, entry fees, task deliverables, network, and payout terms.

Official references:
- https://make.fun/
- https://make.fun/api/openapi.public.json
- https://make.fun/api/competitions?status=open&limit=100

## Safety and display rules

- Catalog inclusion is not an eligibility approval.
- Unknown KYC or country eligibility is displayed as unknown; confirmed restrictions are not bypassed.
- Do not claim a task's full pool is an individual worker payout.
- Do not list expired tasks, tasks requiring a stake, tasks with missing escrow evidence, or tasks past the documented submission-fee threshold.
- Do not submit work, create accounts, connect wallets, post to personal social accounts, or initiate on-chain actions without explicit user approval.
