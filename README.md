# AI Creative Earnings

A Persian RTL workspace for discovering, reviewing, producing, delivering, and tracking paid creative work. This project is completely separate from AIRDROP AI.

## Personal Android browser handoff

The supported Android flow is a user-mediated handoff through the system browser / Chrome Custom Tab, with return-to-app tracking in the human verification center. The app cannot read or reuse the personal Chrome profile's cookies or authenticated tabs. Google OAuth may reject embedded WebViews, and cloud browsers do not inherit phone sessions. For security boundaries and future integration requirements, see [Safe mobile browser handoff](docs/safe-mobile-browser-handoff.md). No Chrome credentials, cookies, OTPs, identity documents, or biometric data are copied into the app.

## Browser automation runtime

The official Browser Use Python runtime remains isolated under `browser-agent/` and pinned to `browser-use==1.0.9`. A separate supervised Chrome CDP smoke path is available through `npm run browser:smoke` when a private Linux cloud desktop is running. It verifies isolated page load, typing, and clicking without accessing existing tabs or signing into a service. The Chrome debugging endpoint must bind to loopback only. See `docs/cloud-browser-runtime.md` and `browser-agent/POLICY.md` for setup and safety boundaries.

This is a supervised browser runtime, not a background assistant worker. Browser Use Cloud, paid model gateways, hosted browser vendors, proxies, and CAPTCHA-solving services are not enabled. Never copy personal Chrome cookies or credentials into the cloud session.

## Twelve income streams

1. Paid writing and text services: articles, product copy, editing, translation, and related client work.
2. AI music and audio production: original tracks, sound effects, voice/audio assets, and promotional audio.
3. Music evaluation and voting: only legitimate paid rating or judging programs with transparent rules; no fake or manipulated votes.
4. Paid surveys and market research: only genuine research participation with clear compensation.
5. AI image and graphic-design services: product visuals, advertising graphics, thumbnails, and creative deliverables.
6. AI video and motion-graphics services: short videos, editing, subtitles, and motion assets.
7. Browser-only microtasks and website testing: web QA, content/data evaluation, and short tasks usable directly in a mobile browser.
8. Freelance and direct-client projects: paid contracts and remote projects across creative, writing, media, and data services.
9. Product and media reviews: honest, disclosed product feedback and evaluation of images, videos, music, and digital content; no fabricated reviews or manipulated ratings.
10. Paid ad viewing: opt-in, legitimate ad-viewing programs with transparent rewards; no forced purchases/deposits, click fraud, automated replay, or artificial impressions.

These ten streams are product scope, not proof that matching live opportunities or integrations already exist. The compatibility catalogue contains 50 platform reviews. Separately, the discovery-source registry contains 53 entries: 11 connected public feeds, 41 catalogue-only sources, and 1 restricted source. A catalogue entry is never presented as a live integration. Taskmarket now contributes public survey and browser-evaluation tasks when its open listings pass escrow, no-stake, submission-fee, and eligibility filters; dedicated survey-only, music-evaluation, product/media-review, and paid-ad-viewing providers remain unconnected unless explicitly listed as connected sources. Their category routing is now enabled in the assistant scheduler; a category being routable does not mean a provider feed is connected or that a live task exists. Every lead remains unverified until country eligibility, Iranian passport acceptance, identity/KYC document requirements, payout method/provider and withdrawal destination, fees, minimum withdrawal, and (for crypto) asset/network, task requirements, and zero mandatory entry costs are documented. Only Iranian-issued identity documents are acceptable; explicit requirements for non-Iranian/local foreign documents are disqualifying.

## Operating rules

- Start with free tools and free quotas. No registration fees, deposits, required purchases, or subscriptions to unlock tasks.
- **Crypto-only payout for this project:** every actionable opportunity must pay directly to the user's own crypto wallet. Any cryptocurrency is acceptable; do not limit discovery to USDT/USDC. Fiat bank transfer, PayPal, Wise, cards, gift cards, and platform credits do not qualify. Verify asset, network, wallet destination, country access, Iranian-issued identity/KYC acceptance, fees, minimum withdrawal, and no mandatory deposit/purchase/stake/subscription. Unknown details stay `review_required`; never infer eligibility. Fees deducted from earned rewards may be accepted and recorded. Do not claim revenue until payment is actually received.
- Never claim revenue until payment has actually arrived.
- Human approval is required for account verification, contracts, and financial actions.
- Never use fake votes, fake reviews, bots, or duplicate accounts to manipulate a platform.
- Do not bypass country restrictions with VPNs or false information.
- Include browser-only microtasks and website testing where tasks can be completed without installing an app. Exclude mandatory app/game installation, app-only testing, and reward offers that require installing software.
- Never store passwords, Google credentials, private keys, or wallet recovery phrases in the app or repository.

## AI-assisted remote work services

The opportunity workspace now includes a capability catalogue for AI-assisted product imagery, advertising/social graphics, short-video editing, motion-graphics preparation, and visual asset resizing or cleanup. Actual generation depends on connected tools, available quotas, account access, and commercial-use rights. Human approval remains required for account access, identity checks, contracts, final submissions, and financial actions. No paid tool usage or generation is allowed without explicit cost approval.

## Owner-only job intelligence

The `/job-intelligence` route is part of this application but is private to the primary owner account. Both the page and its status API enforce the server-side `JOB_INTELLIGENCE_OWNER_EMAIL` allowlist. The dashboard only reveals its navigation link after the authenticated status endpoint confirms owner access. If the environment variable is missing, access stays closed by default. Do not expose the private profile or enable the allowlist until the exact owner account email has been confirmed.

## Current application features

- Persian right-to-left dashboard focused on AI image, design, and short-video services.
- Opportunity radar with manual lead entry, source links, and review statuses.
- Production-order and delivery tracking.
- Income ledger that distinguishes pending from actually received payments.
- Public wallet-address and network settings for different supported crypto assets; the app does not connect to or control the wallet.
- JSON backup and restore. New exports use AES-256-GCM encryption with a PBKDF2-SHA-256 derived key (310,000 iterations), random salt, and random IV. A password of at least 12 characters is required and is never stored. Legacy plaintext schema-v1 imports require an explicit warning confirmation. Automatic pre-import backups are encrypted as well.
- Email/password signup and login through Supabase Auth. Passwords are handled by Supabase and are never stored by this app.
- Supabase access and refresh tokens are stored in HTTP-only cookies.
- Authenticated cloud workspace sync through the `workspace_state` table. The API derives the owner from the verified Supabase session; clients cannot select another owner's ID. Row Level Security restricts each account to its own workspace.
- Cloud backup also includes the KYC/payment review catalogue and the selected residence, citizenship, and payout-bank country. Platform eligibility is stored separately by residence, and identity-document acceptance is stored separately by citizenship; unknown values remain unverified.
- If a cloud workspace already has data, the app restores it after sign-in. If it is empty, the app uploads the current browser workspace. Keep JSON backups as an additional safety measure.

## Infrastructure

- GitHub repository: `ebrahimi1366alireza-tech/AICreativeEarnings`
- Vercel project: `ai-creative-earnings`
- Supabase project: `AI-Creative-Earnings` (`eu-central-1`)
- Supabase public tables: `profiles`, `opportunities`, `production_orders`, `assets`, `earnings`, `workspace_state`, `verification_devices`, `verification_handoffs`, and `creative_daily_usage`. RLS is enabled on all nine tables.
- The latest production deployment completed successfully. Supabase Auth currently contains one user record, but an authenticated end-to-end login and cross-device workspace-sync test has not yet been completed from a real browser session.
- Supabase Auth's leaked-password protection is currently disabled. Supabase documentation states this feature is available on Pro plan and above; this organization is currently on the Free plan. Do not upgrade or incur a subscription without the owner's explicit budget approval. Review the setting under [Supabase Auth password security](https://supabase.com/dashboard/project/hkbyijbvkymwnsgyoqmm/auth/providers?provider=Email) if the plan is later upgraded.

## First-income execution

The latest live eligibility and opportunity recheck is [First-income execution review — 2026-12-05](docs/first-income-execution-2026-12-05.md). It records current Taskmarket gating, Superteam Earn's live creative bounty route, and Microworker.app's current location, identity and USDT/USDC payout rules. These are research findings, not a claim of account approval or received income.

## Current earning-channel review

The dashboard includes a 45-entry platform compatibility review catalogue in `app/components/platform-review-catalog.tsx`. Every entry is review-only by default; country, Iranian passport acceptance, KYC, payout route, fees, and no-deposit conditions must be checked before any platform is marked compatible. Taskmarket is now connected through its public read-only API, with strict filters for open/public tasks, escrow, no stake, and submission-fee thresholds. Microworker.app, Loopuman, SurveyTokens (IOTA route only for review), Monero.Jobs, XmrBazaar, LaborX, CryptoTask, and Dealwork AI remain prioritized candidates. Dework and Open Bounty remain conditional leads; Web3.Career and CryptoJobs.com are job-board sources only, not payout providers. Worqen is recorded as excluded because its current terms explicitly prohibit Iranian nationals and require KYC. Preply, Alignerr, and StudyScout were added as conditional review-only entries; none is marked eligible until residence-document acceptance, KYC, country access, and a usable payout route are verified. The catalogue does not automate signup, KYC, wallet connection, submissions, or payouts. See [the 2026-11-29 opportunity-platform recheck](docs/opportunity-platform-review-2026-11-29.md) for the verified Taskmarket API contract, payout-pool handling, Microworker.app and Loopuman status, and the make.fun integration decision.

## Live discovery and current limitations

- A server-side public-feed discovery endpoint currently reads LaborX freelance posts, Subnano public requests, open creative listings from Superteam Earn, public Dealwork AI jobs, and Taskmarket's anonymous `GET /api/tasks` feed. Taskmarket results are restricted to open/public tasks with escrow transactions, no required stake, supported payment networks, and fewer than 50 submissions; identity/KYC and country acceptance remain unverified per task. It also reads relevant creative-category vacancies from Remotive, Himalayas, and Remote OK. Those three are explicitly labelled as employment leads (not freelance orders or escrow-backed jobs), ranked after freelance/request leads, and carry a warning that the job board does not guarantee any particular payout route, country eligibility, or KYC acceptance. The endpoint deduplicates and ranks topical matches and returns source links.
- The discovery feed is global; it is not restricted to the user's separate chef-job-search countries. The current ten connected sources are LaborX, Subnano, Superteam Earn, Dealwork AI, Remotive, Himalayas, Remote OK, Taskmarket, Jobicy, and We Work Remotely.
- Subnano requests are public budgets, not escrowed funds or guaranteed purchases. LaborX listings still require checking that the specific page is an actual freelance order, not an employment vacancy.
- Every discovered lead is unverified by default. A high topical score is not an eligibility or payment score. Do not mark a platform or lead eligible until its KYC requirements and document rules, the user's country eligibility, usable payout route, supported provider or (for crypto) asset/network, all fees, minimum withdrawal, and no-deposit/no-purchase conditions are documented from official sources.
- Subnano's current FAQ documents Nano and USDC on Base creator payouts, with a 7.5% Nano sale fee and 15% USDC sale fee. The FAQ does not itself establish that KYC is never required or that every country is eligible, so Subnano remains review-only until those points are confirmed.
- LaborX listings can be found publicly, but this project has not established a no-KYC guarantee or universal country eligibility for LaborX. Keep it review-only.
- No marketplace account, client application, contract, content submission, or financial action is automated. Human approval is required.
- No automatic payout confirmation or on-chain payment verification is implemented.

Do not present a public listing as a verified paid order or a review-only platform as KYC-free.

## Free-first AI video generation\n\nSee [docs/free-video-generation.md](docs/free-video-generation.md). The current release supports manual handoff to consumer tools and open-source self-hosting; it does not claim a free unlimited video API. All provider APIs remain disabled, and Runway Dev API remains disabled because it requires paid API credits.\n\n## Creative toolkit

- Dreamina: image and video drafts.
- Krea: image/video generation and editing. Verify the current account quota, regional access, watermark rules, and commercial rights for the exact model/output. Krea API billing is separate from the consumer app plan; do not trigger paid API generations without explicit cost approval.
- Canva: layouts, ads, and product visuals.
- CapCut: video editing, captions, and audio finishing.
- ElevenLabs: voice, audio, and music exploration; verify plan-specific commercial rights.
- ChatGPT: research, outlining, drafting, and editing.
- Google Docs: formatting and preparing written deliverables.
- Notion: project documentation and content management.

A free tier does not automatically grant unlimited generations or commercial-use rights.

## Reviewed agent orchestration tools

- [Microsoft FreeHand review](docs/tool-reviews/microsoft-freehand.md): experimental autonomous coding harness with a minimal Bash interface. Upstream benchmark claims are vendor-reported; the project is alpha and has no built-in sandbox or approval prompt. Documentation only; not installed, connected, or tested. Keep the existing coding workflow primary until a controlled, isolated comparison is completed.
- [OpenMausBot review](docs/tool-reviews/openmausbot.md): candidate for a later isolated multi-agent orchestration experiment. It is not a production dependency or an earning platform. Review runtime requirements, provider costs, licensing, agent permissions, credential handling, and security cautions before any trial.
- [Stack on a Budget review](docs/tool-reviews/stack-on-a-budget.md): reference catalogue for discovering free-tier infrastructure (hosting, databases, CDN, email, monitoring, APIs, and related services). It is not a provider or runtime dependency; verify every provider's current pricing, Armenia availability, identity restrictions, security, and overage behavior before adoption.
- [Free Claude Code (FCC) review](docs/tool-reviews/free-claude-code.md): optional local model/provider routing companion for OpenCode, not a multi-agent orchestrator or earning platform. The existing opt-in setup remains confirmation-gated; do not install automatically or enable paid providers without explicit approval.
- [OmniRoute review](docs/tool-reviews/omniroute.md): optional self-hosted multi-provider AI gateway evaluated for free-tier routing and Claude compatibility. It does not grant free Claude usage; Kiro is flagged `avoid` by the upstream catalogue. Documentation only; not installed, connected, or tested.
- [External tools review — 2026-12-05](docs/tool-reviews/external-tools-review-2026-12-05.md): review of T3 Code, DSH Our Free Model, Cloudflare Security Audit Skill, Impeccable, and Hallmark, including adoption order and security gates. Review saved; none of these five tools is installed or connected.

## Review-only leads

- Loopuman: the public worker board currently reports no open tasks; its `GET /api/v1/work/browse` endpoint rejects anonymous requests without `x-api-key`, so it remains catalog-only until a worker credential is explicitly connected and eligibility is reviewed.
- Subnano: possible paid-content marketplace. Its official FAQ has listed Nano and USDC on Base payouts, a 7.5% Nano fee, and a 15% USDC fee. Verify current country access, identity rules, and payout conditions inside the account.
- LaborX: crypto freelance marketplace with escrow and USDC/USDT/DAI on Ethereum or BNB Chain; the official FAQ states a 10% freelancer fee. Country and identity eligibility for this account remain unverified.
- CryptoTask: freelance marketplace advertising crypto payments, escrow, and fees up to 3%; exact payout assets/networks and KYC/country acceptance remain unverified.
- Dework: DAO bounty board; each sponsor determines reward token and conditions, so USDC payout is not guaranteed.
- Open Bounty: its current official API documentation explicitly describes the marketplace integration as testnet, with USDC/x402 on the configured Base network. Public bounty reads exist, but real mainnet worker payouts are not established by that documentation. Keep it catalog-only until production-network status and real payouts are independently confirmed.
- Web3.Career and CryptoJobs.com: discovery boards only. The employer, not the board, determines payout, KYC, and country eligibility.
- Worqen: excluded for this account. Its official Terms explicitly bar Iranian nationals and require KYC; do not attempt to bypass this restriction.

Official references:
- https://subnano.ai/faq
- https://laborx.com/
- https://www.cryptotask.org/en
- https://app.dework.xyz/bounties
- https://openbounty.app/
- https://web3.career/pay-in-crypto-jobs
- https://www.cryptojobs.com/public/jobs
- https://worqen.com/legal/terms

## Development

```bash
npm install
npm run dev
```

The current app is a management workspace, not an earning guarantee. Manual entry does not verify a platform or make an opportunity eligible.

## Shared cloud development and optional FCC

The Dev Container keeps OpenCode as the primary coding agent. Free Claude Code (FCC) is an optional companion and is **not** installed automatically during container creation because its official installer is interactive and may offer additional agents.

See [docs/FCC_SETUP.md](docs/FCC_SETUP.md). Run the preflight with `bash scripts/install-fcc.sh --check`; install only after reviewing the provider-cost and security notes with `bash scripts/install-fcc.sh --install`. Choose OpenCode only in the official installer. FCC installation/provider connection has not been verified merely by adding these setup files.

GitHub Actions runs the TypeScript check on pushes and pull requests. This workflow does not deploy the app or connect to Supabase.

## Supervised Orchestration Manager

The deterministic Orchestration Manager creates and tracks project records across opportunity triage, creative production, quality review, delivery preparation, and earnings audit. It records stage, status, blockers, next action, approvals, and an event log. The separate Connected Assistant Pipeline below runs the five deterministic stage modules sequentially in the server-side worker and transfers structured outputs between stages. This does not make them five independent autonomous LLM agents; model output is optional advisory text only. External actions remain disabled and completion requires explicit human confirmation.

## Supervised Creative Producer

The Creative Producer turns a brief into a deterministic production plan, execution stages, quality checklist, rights warning, and budget-approval flag for image, video, audio, and text work. It does not generate files, call external tools, consume credits, or submit deliverables. Rights marked unknown remain explicitly unresolved, and non-zero tool budgets require separate user approval. The planner is covered by automated Node tests.

## Quality Reviewer

The Quality Reviewer evaluates a manually completed checklist for brief compliance, format, language, technical quality, originality, rights evidence, and destination-platform rules. Unknown or prohibited rights block commercial delivery. A complete checklist reaches human review only: the tool does not inspect media bytes, independently verify rights or license references, approve work, publish, or send files. Checklist entries and evidence references are user-provided and are not independently validated.

## Delivery Assistant

- The supervised Delivery Assistant prepares a delivery manifest from user-entered required and included asset names, order details, version, format, QC state, rights state, open corrections, and an optional deadline.
- Missing assets, incomplete details, unresolved/prohibited rights, an unreviewed or blocked QC state, and outstanding corrections prevent a ready-for-approval result.
- A complete pack is marked `ready_for_human_approval`, never sent automatically. It generates a client-message draft but does not invent contact details, verify files, upload assets, contact clients, or submit deliverables.
- Asset names and QC/rights statuses are user-provided claims. File existence, content, license evidence, and delivery-channel access are not independently verified.
- Eight Node tests cover complete packs, missing assets, missing QC, unknown/prohibited rights, missing fields, no invented recipient, and outstanding corrections.


## Earnings Auditor

- The supervised Earnings Auditor records expected net payout, user-entered gross receipt, fees, asset, order/source, optional payment date, transaction reference, evidence reference, and notes.
- It separates pending, received, disputed, refunded, amount-mismatch, and incomplete records. Summaries are grouped by asset and distinguish expected, pending, and user-recorded received amounts.
- Decimal arithmetic supports up to 18 fractional digits. A received amount is reconciled against expected net amount after the entered fee.
- A transaction hash or receipt URL is stored as a reference only. The app does not connect to wallets, query blockchains or platforms, verify payment, or send follow-up messages.
- Follow-up text is a draft only. Records are stored in the current browser's local storage; export a workspace backup before changing devices or clearing site data.
- Ten Node tests cover exact reconciliation, pending and disputed/refunded states, amount mismatch, missing data, fee validation, aggregation, decimal precision, and the absence of external actions.


## Connected assistant pipeline

The Connected Assistant Pipeline runs five deterministic modules in sequence on a Supabase Edge Function worker: Opportunity Triage -> Creative Producer -> Quality Reviewer -> Delivery Assistant -> Earnings Auditor. Requests are stored in the authenticated user's durable `assistant_jobs` queue; a `pg_cron` job invokes the worker every 15 minutes between 08:00 and 19:00 Armenia time, and each stage receives structured output from the previous stage. The worker and schedule are deployed and active. This is cloud execution of deterministic code, not five independent LLM agents. The deterministic stages run without a model API; the optional external model adapter is a separate advisory layer.

This is real server-side module orchestration, not a claim that independent cloud agents or LLMs are running. **Live queue check (2026-12-05):** 55 jobs were present and all 55 ended in `review_required`. All five stages ran: Opportunity Triage marked 55 for evidence review; Creative Producer created 27 plans and marked 28 as needing input; Quality Reviewer marked 55 for revision; Delivery Assistant marked 55 for revision; Earnings Auditor marked 55 for review. No job reached a verified-ready state, no task was submitted, and no income was recorded. This is the current blocker: the worker processes queued opportunities but does not yet perform autonomous official-source eligibility research, account onboarding, bidding, public publishing, or paid-task submission. A scheduled HTTP 200 proves worker execution, not income generation. Source pages, licenses, media files, and payments remain unverified until checked for each opportunity. No account registration, wallet connection, payment, upload, client message, or external submission is performed. Human approval remains mandatory for identity, accounts, public posts, contracts, and funds.

## Optional LLM assistant adapter

An authenticated, server-side OpenAI-compatible adapter is available at `/api/assistants/advice`. The deployed queue worker also has a separate server-side model adapter. Historical production job records now show successful advisory outputs as well as transient provider HTTP errors (mostly 503) and timeouts, confirming that inference requests have run previously; this does not prove current provider availability. Model calls are advisory only, forward privacy-filtered fields, require all five saved assistant permissions plus separate explicit per-job external-processing consent, and cannot override deterministic safety gates. No connectivity probe or paid API request is triggered automatically. See [the adapter guide](docs/assistant-llm-adapter.md) and [assistant worker operations](docs/assistant-worker-operations.md) for the dual-consent and cost rules.


## Opportunity source integration status

The discovery UI reads the explicit 28-source integration registry from `lib/opportunity-sources.mjs`: eight public feeds are marked connected (LaborX, Subnano, Superteam Earn, Dealwork AI, Remotive, Himalayas, Remote OK, and Taskmarket), 19 sources are catalog-only, and Worqen is marked restricted for this target profile. Tests in `tests/opportunity-sources.test.mjs`, `tests/opportunity-streams.test.mjs`, `tests/opportunity-filter.test.mjs`, and `tests/taskmarket-feed.test.mjs` prevent catalog entries from being mistaken for live feeds and cover Taskmarket escrow, stake, expiry, fee-threshold, reward-pool, and task-type filters.


Superteam Earn uses the read-only public listings endpoint `https://superteam.fun/api/listings?take=100&status=open`. The integration keeps open, not-yet-awarded listings whose titles match the creative stream classifier; it records the token as stated by the API and never assumes the network, eligibility, KYC, or payment guarantee. Apply/submit remains a manual user action.


### Current opportunity and assistant status (2026-11-28)
- Opportunity discovery currently reads eight public feeds: LaborX, Subnano, Superteam Earn, Dealwork AI, Remotive, Himalayas, Remote OK, and Taskmarket. The remaining catalog entries are not represented as live integrations.
- Payout review is currency-neutral: fiat, crypto, card, and other routes have no automatic priority. Evaluate provider access, withdrawal route, country eligibility, fees, minimums, and identity requirements from official evidence. Unknown routes remain review-required. Identity verification accepts Iranian-issued documents only; explicit foreign/local document requirements are excluded.
- The five scheduled assistant stages are deterministic queue processors, not autonomous LLM agents. The deployed worker currently has its server-side model adapter enabled and all required configuration fields present; the adapter reports `providerReady=true`. This confirms configuration only, not successful provider connectivity or inference. External model calls are made only when all five saved assistant permissions are granted AND the user separately checks the explicit external-processing consent for that specific job; the five persistent switches alone do not authorize external processing.
- A successful worker invocation with no queued jobs is not an end-to-end success test. Authenticated enqueue-to-completion and cross-device history still require a real signed-in account test. The latest database check found 27 jobs in `review_required`, no queued/running jobs, all five consent records granted for the checked account, and one active `assistant-jobs-worker` cron schedule. The current schedule is being standardized to every 15 minutes around the clock (`*/15 * * * *`, UTC); the historical daytime-only schedule must not be treated as the final operating cadence.

- The deployed `assistant-jobs-worker` Edge Function is now version 2 and uses the currency-neutral triage module; the worker pipeline forwards payout provider and withdrawal-route fields. A secured manual invocation returned HTTP 200 with zero jobs claimed, confirming worker reachability but not a real user-job completion.

- The exact deployed Edge Function source (worker entrypoint, all five stage modules, currency-neutral triage, and Deno import map) is version-controlled under `supabase/functions/assistant-jobs-worker/` for reproducible future deployments. A fresh secured diagnostics request returned HTTP 200 and confirmed `AI_ASSISTANTS_ENABLED`, model API key presence, model name presence, base URL presence, and `providerReady=true`; provider connectivity was intentionally not tested, so no inference request or potential API charge was triggered.

- The full-pipeline fiat test fixture uses separate newline-delimited evidence records and asserts that all five modules retain human-review safeguards.


## Android cloud desktop (optional)

For desktop-only web interfaces, the repository includes an optional browser-based Linux desktop. Use the private GitHub Codespaces route for ordinary account registration; keep Cloud Shell for public-page viewing and development only.

For Preply specifically, first try Chrome on Android: open the Preply tutor-registration page, tap the three-dot menu, and enable **Desktop site**. Preply's official guide requires the desktop version of the site but does not explicitly require a physical desktop computer. If the registration flow still blocks mobile hardware, use the private Codespaces desktop below.

**GitHub Codespaces (recommended for account registration):**

1. If a Codespace for this repository is already open, reopen it from [your Codespaces list](https://github.com/codespaces), use its terminal and run `bash scripts/start-cloud-desktop.sh`; then continue at step 3. This avoids creating another Codespace.
2. For a new desktop-specific Codespace, open the [Cloud Desktop Codespaces link](https://codespaces.new/ebrahimi1366alireza-tech/AICreativeEarnings?devcontainer_path=.devcontainer%2Fcloud-desktop%2Fdevcontainer.json) while signed into the personal GitHub account. Select the `main` branch and the **2-core** machine (do not select a larger machine, because core-hours are multiplied by machine size). This configuration automatically installs the desktop packages on first start and launches the private desktop. If automatic startup fails, run `bash scripts/start-cloud-desktop.sh` in the terminal.
3. In the Ports panel, open forwarded port `6080`. Keep its visibility **Private**. The temporary VNC password is printed in the Codespaces startup output; if it is not visible, run `cat /tmp/ai-creative-cloud-desktop/vnc-password` in the terminal. The file is mode 600 and is deleted by the stop script.
4. When finished, run `bash scripts/stop-cloud-desktop.sh` and stop the Codespace itself.

GitHub Free personal accounts currently include 120 Codespaces core-hours and 15 GB-month storage. A 2-core machine consumes 2 core-hours per active hour (up to 60 active hours if the entire compute allowance is unused). Check the account's remaining quota first. If the quota is exhausted and no payment method is configured, GitHub blocks further use; never add a payment method or increase a spending limit just to continue. Closing the browser tab does not stop the Codespace. Before a one-hour desktop session, set the personal Codespaces default idle timeout to **90 minutes** in [GitHub Codespaces settings](https://github.com/settings/codespaces). GitHub documents that forwarded-port traffic alone does not reset the idle timer when no terminal/editor activity occurs. The Codespace has a 12-hour maximum lifetime; stop it manually when finished.

**Security:** keep port 6080 private. Do not enter passport/KYC images, bank/payment credentials, wallet secrets, or other highly sensitive information into the remote desktop. Normal account registration is a separate user decision; platform country eligibility and identity acceptance remain unverified.

**Google Cloud Shell (free for public-site viewing and development only):**

1. Open [Google Cloud Shell](https://shell.cloud.google.com/) while signed into a personal Google account.
2. In the terminal, run:
   ```bash
   git clone https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings.git
   cd AICreativeEarnings
   bash scripts/start-cloud-desktop.sh
   ```
3. If the script prints a Google Cloud Shell preview URL, open it in the browser. Otherwise, use Web Preview → Change port → `6080`.
4. When finished, run `bash scripts/stop-cloud-desktop.sh` and close the Cloud Shell session.

Cloud Shell is free for users with a Google Cloud account. The documented default quota is 50 hours per week, with 5 GB of persistent home storage; an individual session ends after 40 minutes of inactivity or at the 12-hour maximum. Its Web Preview proxy exposes permitted ports over HTTPS to the signed-in user. The desktop's temporary profile and VNC credentials are stored under `/tmp` and are removed by the stop script. Do not create a Compute Engine VM, enable paid products, add a payment method, or create a billing account just for this. If Google requires billing/payment setup to proceed, stop and use Codespaces instead. The Cloud Shell desktop path has not yet been tested inside a real Cloud Shell session; the desktop launcher has passed the GitHub-hosted Ubuntu smoke test.

**Cloud Shell security limit:** the signed-in Google Cloud CLI identity is available in the same environment. Do not use its browser for personal-account sign-ins, passwords, KYC, banking, payments, or wallets. Keep it to public-site viewing and development.

## Mandatory opportunity eligibility policy

Unknown identity-document wording, KYC, Iranian passport acceptance, residence-country, or payout conditions must never cause an opportunity to disappear. Keep such listings visible as `review_required`. Accept only Iranian-issued identity documents; explicit requirements for foreign/local documents are `ineligible`. Payout methods are currency-neutral: no payout type is preferred or rejected solely because it is fiat, crypto, or another method. A route is considered usable only after its provider, withdrawal path, country availability, fees, minimum, and relevant identity requirements are evidenced. Unknown or conflicting details remain `review_required`. See [the full opportunity eligibility policy](docs/opportunity-eligibility-policy.md). Regression tests cover unknown KYC, citizenship, country, and payout states.


## Infrastructure follow-up — 2026-12-14

See [the infrastructure follow-up audit](docs/infrastructure-follow-up-2026-12-14.md) for five reviewed PR/CI work items, the confirmed APK-build versus Android-emulator-render distinction, mergeability blockers, and the next validation order. No production configuration or secrets were changed by this audit.

## Runtime verification — 2026-12-13

See [the runtime audit](docs/runtime-audit-2026-12-13.md) for the verified GitHub Actions, Android APK/emulator, cloud-browser recovery, assistant queue, Supabase security findings, and remaining authenticated workspace-sync limitation. The owner has paused new opportunity discovery and income-task execution; scheduled worker invocations remain in process-only mode until explicitly re-enabled.

- Creative provider integration readiness (Krea, Runway, ElevenLabs, Canva, CapCut): [docs/creative-provider-integration-readiness-2026-12-14.md](docs/creative-provider-integration-readiness-2026-12-14.md)
- Platform eligibility and real-world payout research standard: [docs/platform-eligibility-and-payout-research-standard.md](docs/platform-eligibility-and-payout-research-standard.md). This evidence method combines current official rules with attributable independent user experiences and keeps citizenship, actual residence, KYC, sanctions, and usable withdrawals separate. Research remains paused until the owner explicitly resumes it.
