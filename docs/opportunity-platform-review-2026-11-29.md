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

## Newly submitted platforms — 2026-11-29

### Preply — tutor marketplace; conditional review-only

- Official tutor registration instructions say tutor signup currently requires the desktop version. This is a practical blocker for a phone-only workflow unless a supported desktop browser is available.
- Preply requires identity verification before withdrawal. It does not verify IDs issued by Iran, but explicitly encourages applicants residing in another non-restricted country to verify with a document issued by their country of residence. Acceptance of a specific Armenian residence document is not guaranteed.
- Applicants resident in Iran are restricted. Armenia is not named in the published restricted list; do not infer that this alone proves eligibility.
- Tutor signup is free. The first trial lesson with each new student is charged 100% commission; subsequent lesson commission starts at 33% and falls to 18% with completed teaching hours.
- Withdrawal methods include Wise, PayPal, Payoneer, and Skrill. The published bank-transfer country list does not include Armenia; availability of the other methods for an Armenia-based account must be checked inside the account before teaching.
- Keep eligibility and payout unknown until Preply confirms the user's residence document and a usable withdrawal method.

Official references:
- https://help.preply.com/en/articles/4175138-register-to-teach-on-preply
- https://help.preply.com/en/articles/4175176-identity-verification-guidelines
- https://help.preply.com/en/articles/4171383-preply-commission-model
- https://help.preply.com/en/articles/15083120-how-to-withdraw-your-earnings

### Alignerr — AI evaluation and expert data work; conditional review-only

- The official process supports signup on mobile or desktop, requires a resume/profile, phone verification, and identity verification through Persona.
- Project-specific assessments or recorded AI interviews may be required.
- After approval, workers must sign a consulting agreement and configure Stripe Connect or PayPal according to location. Public materials do not establish that an Armenia-based account with an Iranian passport can pass Persona or receive payouts.
- Alignerr's Terms grant broad, perpetual, worldwide rights to use interview recordings, name, audio, image, likeness, and interview materials, including for AI training, and state that no payment is owed for interview participation. Review this release before consenting.
- No mandatory worker subscription or deposit is stated in the onboarding materials reviewed. Do not assume project availability or advertised hourly ranges are guaranteed earnings.
- Keep country, passport, KYC, and payout status unknown pending written confirmation.

Official references:
- https://www.alignerr.com/process
- https://www.alignerr.com/privacy
- https://www.alignerr.com/rules

### StudyScout (joinstudyscout.com) — paid research discovery; conditional review-only

- This is a paid-research opportunity directory and occasional study operator, not a guaranteed-paying employer. Its Terms say third-party study providers select participants and pay them, and StudyScout does not guarantee third-party availability or payment.
- Its Terms permit paid subscriptions for some features, with automatic renewal and generally non-refundable fees. Do not buy a subscription; only investigate free listings that show their own compensation and have no entry fee.
- The Privacy Policy says StudyScout may retain a PayPal email for payouts on studies it operates, and may share demographic details, study answers, and requested audio/video recordings with a study client. Study partners can separately collect data under their own policies.
- The site advertises online studies and 48+ opportunities, but country-specific eligibility for Armenia, Iranian passport acceptance, and payout access are not established. Each study has separate screening and terms.
- Keep as catalog-only; require a visible study, country acceptance, compensation, payment route, and data-use terms before marking any individual opportunity eligible.

Official references:
- https://joinstudyscout.com/
- https://joinstudyscout.com/terms
- https://joinstudyscout.com/privacy
## Cloud desktop access review — 2026-11-29

User constraint: the user works from an Android phone and does not own/use a physical laptop. Do not treat desktop-only platform onboarding (notably Preply tutor registration) as an automatic exclusion. Evaluate a cloud desktop/browser workflow that the user can control from Android.

Options to investigate, free-first and without activating paid subscriptions:
- **GitHub Codespaces:** useful for cloud development and terminal tasks, but not a full graphical desktop by itself. Do not describe it as a Chrome desktop replacement.
- **Cloud Linux desktop with Chrome/Chromium:** potentially suitable for desktop-only registration and browser workflows if it can be accessed comfortably from Android. Check free-tier availability, session persistence, resource limits, browser compatibility, and whether the provider permits the intended use.
- **ChatGPT Work Cloud Browser:** evaluate for supported website navigation and multi-step browser workflows. Confirm actual availability and whether the target site works; do not assume it can complete every signup or identity-verification step.

Acceptance criteria before choosing a solution:
1. Android phone can connect and operate the desktop/browser without a physical computer.
2. Prefer free options or genuinely free allowances; no paid plan, trial conversion, or recurring subscription without explicit user approval.
3. Do not store or transmit passport, residence, KYC, wallet, or payment secrets through an untrusted remote desktop provider. Identity verification must remain on the platform's legitimate flow and under the user's direct control.
4. Do not use VPN, proxy, or location spoofing to bypass country restrictions or misrepresent residence.
5. Verify that Preply's desktop registration flow actually works in the selected environment before changing Preply from conditional to practically accessible.
6. Cloud desktop access does not change platform eligibility, identity-document acceptance, or payout restrictions.

Status: investigation requested; no cloud desktop has been provisioned and no paid service has been activated.
### Research update: candidate Android-accessible desktop/browser approaches

- **CloudDesktop (open-source web desktop):** promising mobile-oriented interface with browser access, virtual trackpad, on-screen keyboard, and auto-fit resolution. It is software to install on a Linux VPS, not a free hosted computer; VPS compute still has a cost unless an actually free host is available. Security and maintenance review required before use. Reference: https://github.com/HorusGod007/CloudDesktop
- **RiceWM / env.now:** browser-hosted Linux-like workspace advertised as free to use and running in the browser. It is not established as a full general-purpose Chrome desktop or as suitable for Preply's desktop-only tutor signup; test compatibility before relying on it. Reference: https://ricewm.org/
- **ChromeDeck:** project claims to run desktop Google Chrome locally on ARM64 Android, with about 1.2 GB storage and substantial RAM needs. It is not cloud-hosted, is a preview, and its installation flow includes a Play Protect warning; do not install or recommend as the default without security/release verification. Reference: https://github.com/lophas/chromedeck
- **NebulaVM:** browser VM project currently states that mobile/tablet browsers are intentionally blocked; therefore it is not suitable for this Android-only workflow at present. Reference: https://github.com/robird50/NebulaVM
- **Glass:** remote desktop viewer supports Android browsers, but it requires an existing Mac/Linux host. It does not provide free cloud compute, so it does not solve the missing-host problem by itself. Reference: https://glassdesk.dev/docs

Current assessment: no verified, free, hosted, persistent Linux desktop with full Chrome has yet been established. Do not provision a paid VPS or start a paid trial. Next practical step is to compare genuinely free compute allowances and test a browser-based desktop on Android before any account/KYC workflow.
### Cloud desktop investigation — findings and next test

Research date: 2026-11-29. The options below are not yet approved as the user's working environment; no account has been created and no service has been provisioned.

1. **Switchboard Cloud OS (switchboard.computer):** its site advertises browser-only access, persistent workspace, and a free tier with no credit card. However, the same product page says container-backed compute and outbound network access are on paid plans. The free tier's ability to run a real desktop Chrome browser, access arbitrary websites, and complete Preply tutor registration is not established. Treat as the first low-risk candidate to inspect, not as confirmed fit. Do not enter passport/KYC or payment data until privacy, terms, browser isolation, and free-tier capabilities are verified. References: https://switchboard.computer/ ; https://www.anywhereintelligence.ai/switchboard/legal/subprocessors

2. **GitHub Codespaces:** official GitHub page says personal accounts include 120 core-hours / 60 hours on a 2-core machine and 15 GB storage monthly. Suitable for the app's cloud development, but not a full GUI desktop/Chrome replacement without extra setup. Do not exceed the free quota or enable paid overages. Reference: https://github.com/features/codespaces

3. **exe.dev Linux desktop recipe:** offers persistent Xfce + Chrome + KasmVNC accessible from a browser, including phone/tablet support, but it runs on an exe.dev VM. Pricing/free compute sufficient for ongoing use has not been verified; do not deploy or start billing. Reference: https://exe.dev/deploy/linux-desktop

4. **Google Colab XFCE/noVNC notebook:** a community notebook describes a temporary desktop/browser session (claimed around 12 hours) accessed through a tunnel. This is ephemeral, community-maintained, and exposes a remote desktop through a tunnel; it is unsuitable for signing into sensitive accounts or handling identity/KYC. At most, use for a disposable non-sensitive compatibility test after reviewing the notebook and tunnel provider. Reference: https://colab.research.google.com/github/M5Develop/Cloud-Desktop-Colab-kaggle/blob/main/colab_desktop.ipynb

5. **Local Desktop for Android:** free open-source Arch Linux/Xfce desktop running locally on compatible ARM64 Android, with desktop Firefox/Chromium. It is not cloud-hosted, but may be a fallback if a cloud desktop cannot meet the free/security requirements. It requires several GB of phone storage and should be security/release-checked before installation. Reference: https://localdesktop.github.io/

Decision: do not start paid exe.dev/VPS, do not use Colab/noVNC for personal account or KYC sessions, and do not claim Switchboard is a verified Chrome desktop. Next safe action is a non-sensitive browser/mobile compatibility check of Switchboard's free workspace and a separate review of its terms/privacy and browser capabilities. If it cannot run a real browser, retain Codespaces for development and continue seeking a genuinely free hosted desktop.
#### Switchboard plan limits verified from its published pricing page

- Guest/free: $0, no credit card, 2 GB storage, 60 Linux minutes per day, 2 vCPUs, 4 GB RAM, 1x AI usage. The desktop and built-in apps are available on free; daily Linux compute is capped.
- Basic: $9.99/month; removes the daily Linux time cap. Do not activate without explicit user approval.
- Pro: $29.99/month; do not activate without explicit user approval.
- Switchboard describes its browser as an app inside its web OS, not explicitly as a full unmodified Chrome installation. The free tier's 60-minute Linux allowance and arbitrary external browser access still require a live test.
- Its published privacy policy lists email, usage/workspace/container logs, TLS, hashed passwords, Stripe, Amazon SES, and Cloudflare. Terms are brief and provide an 'as is' service with no warranty. This is not enough evidence to entrust it with passport/KYC or payment credentials.

Official pricing, terms, and privacy pages checked: https://switchboard.computer/pricing ; https://switchboard.computer/terms ; https://switchboard.computer/privacy
#### Additional candidates checked

- **Cloudbrowser.tv:** official pricing says Free includes only 1 browser-hour per month and one running browser; paid Basic is $20/month. It is a persistent Chrome browser with live view/CDP, but the free allowance is too small for normal onboarding and must not be upgraded without approval. Reference: https://cloudbrowser.tv/
- **Microterm:** free Linux VM runs locally in the phone browser, not in the cloud. Useful for terminal/development experiments, not a cloud desktop or a hosted Chrome desktop. Reference: https://microterm.dev/
- **RiceWM/env.now:** explicitly runs on the user's device and is a browser desktop shell, not a hosted remote computer with a guaranteed full Chrome install. Not a solution to desktop-only signup until app compatibility is demonstrated. Reference: https://ricewm.org/
- **Plasma on the Web:** desktop shell runs locally through WebAssembly, not on a cloud machine; it is an unofficial project and not equivalent to a desktop Chrome environment. Reference: https://plasmaontheweb.com/

#### Current shortlist and exclusions

1. Switchboard Guest is the only cloud-hosted desktop candidate found so far with a stated no-card free tier and daily Linux compute. It is the first candidate for a non-sensitive trial, limited to 60 Linux minutes/day; verify whether its browser app is a real full desktop browser and whether external sites work before using it for Preply.
2. Cloudbrowser.tv is a cloud Chrome option but only 1 free hour/month; keep as a limited test fallback, not a sustained free workspace.
3. Codespaces remains the cloud development environment, not a graphical desktop substitute.
4. Do not use community Colab/noVNC tunnels for personal account sign-in, identity verification, or payout setup.
5. Do not provision a VPS, paid VM, paid browser tier, or paid trial.

#### Verification still required before any signup

- Open the free candidate from Android and confirm usable viewport, touch/keyboard, browser identity (desktop vs mobile), file/download behavior, and session persistence.
- Confirm access to the actual Preply tutor registration route without attempting account creation or submitting personal data.
- Review provider privacy/terms and whether workspace/browser activity is logged or accessible to provider staff.
- Never store passport scans, residence documents, KYC video, payment credentials, wallet seed phrases, or private keys in the remote workspace.
- Do not spoof location or use the cloud machine to evade sanctions, residency, or platform rules.
#### First-party Vercel sandbox desktop option discovered

- The connected Vercel integration exposes a real Linux GUI desktop: XFCE, terminal, 1280×800, controllable by screenshot/click/type/run tools. Sessions last up to 30 minutes; reopening the same handle within 7 days preserves files, but running apps close.
- Critical cost condition: the tool documentation explicitly says each desktop runs in a Vercel Sandbox and is billed to the team like any other sandbox. The linked team is `Alireza58` (`team_sH7ds6BqKcIQWxLZHJpSI6nk`); team metadata returned no plan or free-quota details. Therefore no desktop was provisioned and no sandbox was started, to avoid an unapproved charge.
- If the user later explicitly authorizes a Vercel sandbox after seeing the cost/plan, this is a practical interactive Linux GUI option; it is not established as free or persistent beyond sandbox retention.
- Available desktop capabilities include browser GUI interaction and shell access. Do not use it for passport/KYC, payment secrets, wallet seed phrases, or location-rule circumvention.

Status: Vercel desktop capability confirmed from tool documentation; actual session intentionally not launched because billing is possible and the user's standing constraint is no paid activation without approval.
#### Switchboard legal and network-access review

- Its own homepage says container-backed compute and outbound network access are on paid plans. Therefore the free tier cannot currently be assumed to support arbitrary external website navigation or a full Chrome workflow; this is a major blocker for Preply signup.
- Terms last updated 2026-03-06 require an account/OAuth login, bill paid plans monthly via Stripe, and provide the service as-is without warranty.
- Privacy policy last updated 2026-03-06 says it collects email, hashed password, usage/workspace/container activity logs, stores uploaded files, and uses Stripe, Amazon SES, and Cloudflare. It does not explain detailed staff access, retention periods, or browser-session handling. Treat as insufficiently transparent for sensitive identity or payment data.
- Conclusion: downgrade Switchboard from first-choice candidate to **unverified / likely unsuitable on free tier** for external desktop-browser onboarding. Do not create an account or upload files until the free external-browser/network limitation is resolved.

Official evidence: https://switchboard.computer/ (features and networking); https://switchboard.computer/terms; https://switchboard.computer/privacy; https://switchboard.computer/pricing
#### Fresh candidate comparison — 2026-11-29

**FastCo (fastco.work) — reject for external signup.** It offers a persistent Linux desktop at 1280×720, 10 fps, 1.25 GiB RAM and 0.5 CPU, but its published limits explicitly say there is no Internet access from the workspace or desktop. It cannot reach Preply or other external onboarding sites. It also has no paid provisioning in the current release. Reference: https://fastco.work/

**RooF — technically suitable but not free for real work.** It provides a genuine cloud Linux desktop and cloud Firefox/browser, mobile touch/keyboard, isolated sessions, and persistent files for account holders. However, the no-account trial lasts only 3 minutes and is wiped; afterward Linux desktop costs $0.05/hour or a $4/month Student plan. No paid top-up or plan without explicit approval. Reference: https://roof.app/en/

**Cloudbrowser.tv — not suitable as a sustained free desktop.** The free allowance is one browser-hour per month, with one browser; Basic is $20/month. It is a persistent isolated Chrome profile with live view and CDP, but the quota is too small for normal onboarding. Reference: https://cloudbrowser.tv/

**RiceWM/env.now — not a remote desktop.** It runs on the user's device, so it does not provide cloud compute or a remote Chrome session. Reference: https://ricewm.org/

**Local Desktop for Android — plausible no-cloud fallback, not selected.** It is an open-source Arch/Xfce desktop running locally on ARM64 Android and offers desktop Firefox/Chromium. It needs several GB of storage and Android background-process settings may need adjustment on Android 12+. Treat as optional fallback only; do not install APKs from unofficial mirrors or bypass Android security warnings. Reference: https://localdesktop.github.io/

**mvmOS — self-hosted only.** It can turn an existing Linux server into a browser desktop, but does not supply free hosted compute. No server provisioned. Reference: https://mvmos.org/

**Decision update:** no candidate currently satisfies all three simultaneously: (a) genuinely free for sustained use, (b) remote cloud Linux desktop with working external browser, and (c) sufficiently clear privacy/security for account onboarding. Do not create accounts, install APKs, start trials that auto-convert, or incur charges. Continue searching for a verifiable free hosted desktop; if none exists, use Codespaces for development and consider local Android Linux only after a separate user-directed safety review.
#### Additional hosted desktop/browser leads — 2026-11-29

**Desktop-as-a-Service (desktop-as-a-service.io) — strongest new free-time candidate, not yet activated.** Official site advertises a free trial limited to 1 hour/day, Ubuntu Desktop 24.04, 4 GB RAM, 8 GB storage and 1 CPU core, with Firefox/Chrome/Edge support. This is a real hosted desktop rather than a browser-only shell. However, requesting the trial requires full name, email and phone; the public legal notice identifies AMBIENT IT (France, SIREN 812271013), but the privacy notice is brief and the service is hourly billed outside the free allowance. No trial request was submitted and no personal details were shared. Before any use, verify that the trial cannot auto-convert or incur charges, and inspect privacy/retention and cancellation terms. References: https://desktop-as-a-service.io/ ; https://desktop-as-a-service.io/Legal%20notice

**MyBrowser.lol — unsuitable for registration.** It offers real remote Chrome/Firefox/Edge/Brave/Tor on Android, but anonymous sessions last 3 minutes (3/day) and free registered sessions 5 minutes (5/day); containers are destroyed after each session and there is no persistent login profile. The service says it logs the opened address, time and IP. This may help test a public page, not complete onboarding or handle personal data. Paid plan begins $8/month; do not activate. Reference: https://www.mybrowser.lol/faq

**RemoteAccessApp — not a cloud-computer provider.** Its free plan can remotely control an existing Windows/Linux PC from an Android browser, without session time limits, but it requires a computer to host the session. It does not supply the missing cloud machine. Reference: https://remoteaccessapp.com/faq

**BlueWato / RemoScreen — same limitation.** These are remote access/control products for an existing host device, not free hosted Linux desktops. They do not solve the no-laptop/no-host constraint. References: https://bluewato.com/en/ ; https://remoscreen.com/

**Termal OS / Neko / CloudDesktop — software, not free compute.** These can provide browser-accessible desktop experiences when installed on a Linux server/VPS, but the user still needs a server. Do not provision a paid host without approval. References: https://termalos.com/ ; https://github.com/m1k1o/neko ; https://github.com/HorusGod007/CloudDesktop

#### Revised shortlist

1. Desktop-as-a-Service free daily hour: investigate terms and trial billing before requesting; no personal data submitted yet.
2. Switchboard Guest: no-card free desktop, but external network/browser capability remains unverified and may be gated.
3. Vercel sandbox desktop: real XFCE desktop, but billed like a sandbox; not launched.
4. Codespaces: development only, not full GUI desktop.
5. MyBrowser.lol: disposable short browser tests only; not account signup.

Never provide passport, residence, KYC video, bank/card data, wallet secrets or private keys to these remote desktop providers. The user must personally control any legitimate identity-verification step. No trial, account, paid plan, or server has been created.
#### DaaS provider due-diligence follow-up

- The official legal notice identifies the publisher as AMBIENT IT, 140 avenue Jean Lolive, 93500 Pantin, France, SIREN 812271013, with hosting by IKOULA. It states form data is intended for the provider's user relationship and lists GDPR access/rectification/opposition/deletion rights.
- The public site does not clearly publish a full desktop-session privacy policy, data retention schedule, security controls, or explicit statement that the one-hour daily trial cannot lead to charges. The free-trial form requests full name, email and phone.
- Third-party software directory/editorial pages corroborate the advertised 1-hour/day Ubuntu free tier, but are not a substitute for provider terms.
- Decision: DaaS remains the best lead to investigate, but do not submit the user's personal contact information or click through an order/configuration flow until the billing and session-data terms are clear. No account or trial started.
#### GoMyDesk free hosted desktop — high-priority candidate

- Official product page describes container-based full desktops (Ubuntu, Windows and macOS) streamed to any web browser, and specifically states no client installation is needed. The free plan is advertised as $0 forever, one Ubuntu cloud desktop, a 2-hour/day session limit, and no credit card. A more detailed rendered pricing snapshot lists 4 GB RAM, 10 GB disk, one user, and no persistent-storage entitlement on Free; persistent storage appears on paid Personal ($7.25/month) and higher tiers.
- This is currently the strongest candidate for a short Preply desktop-browser compatibility test from Android, because it provides an actual hosted Ubuntu desktop rather than a browser-only shell. However, the free plan's persistence and exact daily quota behavior need confirmation in the live account; do not assume files or installed apps survive a stopped session.
- The official site describes container-level session isolation and browser-based access. Its privacy-policy URL exists but the text could not be independently retrieved in this research pass; do not enter identity/KYC or payment data until policy, data retention, account deletion, and provider access are reviewed.
- No account created, no trial launched, no files uploaded, and no payment details supplied.

Official references: https://gomydesk.com/ ; https://gomydesk.com/privacy-policy ; https://gomydesk.com/plan
#### GoMyDesk privacy-policy review

- The published Privacy Policy is dated 1 October 2024. It says the service collects registration details including country of residence, organization, email, username and password; transaction details can include postal address, phone and payment information; and activity/technical data includes desktop usage patterns, CPU/RAM/disk usage, session duration, browser/device type and IP address.
- The accessible policy page exposes headings for sharing, user controls, security and retention but does not provide enough readable detail in the current public page extraction to verify retention periods, staff access, subprocessors, session-file deletion, or the exact contents of the cloud desktop that may be inspected.
- GoMyDesk pricing page confirms Free has no persistent-storage feature (persistent storage is shown only on paid tiers). This is acceptable for a one-off compatibility test only if the session can reach the target website and the account is not used for sensitive material.
- Decision: retain GoMyDesk as the top candidate for a public-page compatibility test, but **not approved for personal account signup, password entry, KYC, identity documents, payout setup, or any sensitive work** until the provider answers the missing privacy/security questions. No account/demo requested.
#### GoMyDesk self-service check and Codespaces fallback

- GoMyDesk homepage confirms it streams full Ubuntu/Windows/macOS desktops to a browser and describes isolated disposable browser sessions. The Free plan page says $0 forever, one Ubuntu desktop, two hours/day and no card; however the only public action on the pricing page is **Reserve a Demo**. That page asks only for a work email so a sales representative can schedule a walkthrough; it does not expose a self-service account-creation or desktop-provisioning flow. Therefore, the advertised Free plan is not yet proven directly accessible to an individual user without sales contact.
- GoMyDesk's browser-isolation solution explicitly logs browsing activity and destroys the container at sign-out. Its remote-workspace product describes persistent desktop sessions, but persistent storage is not included in the public Free plan comparison. Do not treat these as interchangeable.
- Corrected decision: GoMyDesk remains a promising vendor, but cannot currently be treated as an immediately usable free desktop. No demo form submitted and no email shared.

**GitHub Codespaces + noVNC/XFCE** is the strongest no-new-provider fallback to prototype. Official GitHub pricing currently states personal Free accounts receive 120 core-hours (60 hours on a 2-core machine) and 15 GB-month storage. Codespaces can forward a web port, so a private noVNC endpoint could expose an Ubuntu desktop through the browser on Android. This would use the user's existing GitHub account and monthly quota; usage beyond the quota may be billed, so the implementation must keep a 2-core machine, auto-stop, and a $0 spending budget/limit wherever available. The port must remain **Private**, never Public. Do not put passwords, identity/KYC files, wallet data or other sensitive material in the codespace. References: https://github.com/features/codespaces ; https://docs.github.com/billing/managing-billing-for-github-codespaces/about-billing-for-github-codespaces

**Prototype requirements before adoption:** use a disposable Codespace branch/container; install XFCE, Xvfb, x11vnc and noVNC; bind the VNC/noVNC server to localhost or the Codespaces forwarded interface with authentication; set forwarded port visibility Private; auto-stop the Codespace; verify Firefox/Chromium external navigation; verify the Android browser can display and interact; confirm the desktop can be destroyed without leaving user files. No Codespace was created and no quota consumed in this review.
#### Codespaces desktop prototype implementation

- Added optional scripts `scripts/start-cloud-desktop.sh` and `scripts/stop-cloud-desktop.sh`. The start script installs XFCE/Xvfb, x11vnc, noVNC/websockify and Google Chrome, starts a 1440×900 virtual desktop, generates a temporary VNC password, and binds the VNC server to localhost. The web gateway listens on port 6080.
- Updated `.devcontainer/devcontainer.json` to forward port 6080 with `visibility: private`; it does not start the desktop automatically and does not change the existing development startup. CI now syntax-checks both shell scripts and parses the devcontainer JSON.
- Intended use after a Codespace is created: run `bash scripts/start-cloud-desktop.sh`, open port 6080 from the Codespaces Ports panel (confirm it is Private), enter the one-time VNC password printed in the terminal, and run `bash scripts/stop-cloud-desktop.sh` when finished. Codespace must be stopped afterward to avoid consuming quota.
- The scripts have been committed but not yet executed inside a real Codespace; package availability, GUI rendering, Android touch interaction, Chrome launch and port forwarding remain unverified. No Codespace has been created, so no compute quota has been consumed. Do not treat this as ready for identity verification until the live test is completed.

## Android-accessible cloud desktop — GitHub Codespaces

- The repository includes an optional XFCE + Google Chrome + noVNC launcher for a GitHub Codespace. It is intended to provide a desktop browser from an Android browser without installing a desktop OS on the phone.
- The Codespaces dev-container forwards port 6080 as **private**. Keep it private; do not change the port visibility to public. The launcher creates a random temporary VNC password and a temporary Chrome profile, and the stop script removes the profile and credentials.
- Start from the repository's Codespaces page, create a Codespace on `main`, then run `bash scripts/start-cloud-desktop.sh` in its terminal. Open the forwarded private port 6080 from the Codespaces Ports panel. Stop the desktop with `bash scripts/stop-cloud-desktop.sh`; stop the Codespace itself when finished to stop compute usage.
- Official GitHub documentation currently lists 120 free Codespaces core-hours and 15 GB-month storage for personal GitHub Free accounts. A 2-core Codespace consumes 2 core-hours per active hour, so the compute allowance is equivalent to 60 active hours on that machine, before accounting for other Codespaces. The allowance is personal-account based, not organization-account based. Usage beyond quota is blocked if no payment method is on file; if a payment method and spending limit are configured, excess usage can be billable. Confirm the actual account's usage and billing settings before starting.
- Codespaces instances have a maximum 12-hour lifetime. The default idle timeout is 30 minutes. Stop the Codespace explicitly when done; closing the browser tab does not stop it.
- This is a cloud development desktop, not a secure identity-verification environment. Do not use it for passport/KYC, banking, payment accounts, wallet access, private keys, recovery phrases, or sensitive personal information. Platform signup/identity eligibility must still be checked through the user's own trusted device/session.
- No Codespace was created or started by this review, so no compute or storage usage was incurred.

Official references:
- https://docs.github.com/en/billing/concepts/product-billing/github-codespaces
- https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-included-usage
- https://docs.github.com/en/codespaces/about-codespaces/understanding-the-codespace-lifecycle
- https://docs.github.com/en/codespaces/developing-in-a-codespace/creating-a-codespace-for-a-repository


#### GoMyDesk fresh public-page verification — 2026-11-29

- A fresh live scrape of the official homepage confirms the free offer is advertised as $0 forever, one Ubuntu desktop, two hours per day, and no credit card. The homepage describes a full Ubuntu desktop streamed to a browser, with no local client installation. This establishes the advertised product capability, not that a self-service account can actually be provisioned.
- The same pricing comparison marks persistent storage as unavailable on Free; persistent storage is shown on the paid Personal tier ($7.25/month) and higher. The page's public call to action is "Reserve a Demo"; no self-service create-account or launch-desktop flow was exposed in the reviewed public page. The Pro plan is shown at $70/month. Do not choose a paid tier or submit a demo request.
- The privacy policy is dated 1 October 2024. It explicitly lists registration information (including residence country, email, username and password), possible transaction details (including address, phone and payment information), desktop activity (CPU/RAM/disk usage and session duration), browser/device details, and IP address. The accessible policy does not clearly disclose retention periods, employee access to session contents, subprocessors, or the precise deletion behavior for files in a desktop session.
- Therefore, GoMyDesk remains **advertised-free but not proven self-service or sufficiently documented for personal-account use**. No account was created, no demo requested, no contact details shared, and no desktop launched. Do not use it for passwords, KYC, banking, payment accounts, or wallet access.
- Official pages checked live: https://gomydesk.com/ and https://gomydesk.com/privacy-policy . The linked pricing comparison is embedded on the homepage; /pricing and /terms currently return Page Not Found.


- The optional Chrome Web Store extension is listed as offered by "gomydesk", version 1.2, last updated 26 April 2024, with 26 users at the time of review. Its description is only to open links inside GoMyDesk; the homepage says no extension or local installation is required to use the browser desktop. The developer's store disclosure says it does not collect or use data, but this is a developer declaration, not an independent security audit. Do not install it for this workflow.
- Official listing: https://chromewebstore.google.com/detail/gomydesk/pkkgjaejchffflokdjihpacalfflimoa


- VNC protocol compatibility note: classic VNC password authentication uses at most the first eight characters, so the launcher generates eight random alphanumeric characters rather than pretending a longer password adds entropy. The actual access boundary is the GitHub Codespaces **Private** forwarded port; do not expose port 6080 publicly or reuse this temporary password anywhere else.


- A fresh inspection of the live "Holo table theme" Taskmarket page confirms it is a code contribution to a game repository (Git clone, edit JavaScript/CSS, commit, push to a special ref), not a normal graphic-design deliverable. It explicitly says "Worker fit: agent", requires TAP verification, and states that only TAP-verified agents can work it; the web app cannot sign the verifier check. The app now labels this kind of listing as agent-only and explains that it requires a registered agent, CLI/API, and signed requests. It remains visible with the explicit requirement rather than being misrepresented as a normal design order.
- The same page documents a one-time agent registration and ongoing signed work/session/delivery requests. No agent registration, key creation, repository clone, task claim, code submission, or wallet transaction was attempted.


## OnWorks free Ubuntu-in-browser — rejected for account onboarding

- The official site advertises free Ubuntu 22.04 GNOME workstations that run in a browser, with Firefox included in the Ubuntu image description. The public Ubuntu page does not disclose a dependable per-session duration, resource quota, or a clearly documented self-service launch path; its visible "Run online" control resolves to a JavaScript action rather than a direct session URL.
- The Cloud Apps Policy is dated 4 September 2019. It says Google Analytics is used, and Google AdSense partners may collect session activity, device identifiers, geolocation and IP address. It describes user files stored in a remote repository on OnWorks cloud servers; a 10-day inactivity period is used before server-side data removal. It does not provide modern, detailed controls for browser-session isolation or staff access to session contents.
- The Terms of Service say web server access logs may be retained for up to 15 days and copies of deleted user content may remain in backups for some period. Third-party sites are governed by their own policies.
- Decision: do not use OnWorks for Preply/Alignerr/StudyScout sign-in, passwords, KYC, payment setup, or any personal account. It may be considered only for anonymous public-page viewing after an actual launch and session-limit test; no session was launched and no data was entered.
- Official references: https://www.onworks.net/os-distributions/ubuntu-based/free-ubuntu-online-version-22 ; https://www.onworks.net/cloud-apps-policy ; https://www.onworks.net/terms-of-service ; https://www.onworks.net/onworks-default-articles/onworks


## Preply desktop-registration wording — mobile-browser fallback

- The current official Preply tutor-registration article says registration is available only in the **desktop version** of Preply. It does not explicitly say that a physical desktop/laptop is mandatory, nor does it state that the underlying device must be Windows/macOS/Linux.
- Therefore, before provisioning any remote desktop, the lowest-cost compatibility check is Chrome on Android with **Desktop site** enabled. This is only a layout/user-agent compatibility hypothesis, not a confirmed working registration path. If Preply still blocks the flow or requires desktop-only browser features, use the private Codespaces desktop as the next option.
- Do not start KYC or enter payment details during this browser compatibility check. Preply's separate identity article requires a live photo of the passport/government ID during verification and says Iranian-issued IDs are not verified; people residing in another country are encouraged to use a document issued by that country. Acceptance of any particular Armenian residence document remains unconfirmed.
- Official references: https://help.preply.com/en/articles/4175138-register-to-teach-on-preply ; https://help.preply.com/en/articles/4175176-identity-verification-guidelines


#### Cloud desktop smoke-test result

- Added a path-filtered GitHub Actions smoke workflow that installs the same XFCE/Xvfb, x11vnc, noVNC/websockify and Chrome stack, starts the desktop, checks the noVNC page over HTTP, checks the VNC protocol banner on localhost, verifies the Chrome binary, and then stops the services and removes temporary VNC credentials.
- First live smoke run on the GitHub-hosted Ubuntu runner completed all start, browser-page, VNC-banner, and cleanup steps successfully (workflow run: https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/actions/runs/46297024014).
- This proves the script and packages work on a clean Ubuntu runner. It does **not** yet prove a Codespaces instance can be created under the user's remaining quota, nor that GitHub's private port forwarding and Android touch interaction work in a real Codespace. No Codespace was created and no Codespaces quota was consumed.


## DistroSea — free Linux test sessions, not approved for personal accounts

- The official DistroSea Ubuntu launch page offers a browser-based noVNC session and currently shows a queue. It explicitly says users must sign in to obtain internet access inside the operating system; without that, the session is not useful for navigating Preply or other external websites.
- Third-party reporting says an account adds internet connectivity, longer sessions, more resources and queue skipping. The official public pages reviewed do not expose a clear privacy policy, session-data retention schedule, staff-access policy, or a precise free-session duration. No card requirement or payment route was verified.
- Decision: do not sign into DistroSea with Google or another personal account and do not use it for Preply/Alignerr/StudyScout credentials, KYC, payment or wallet access. At most, it is a disposable Linux demonstration environment without personal data. No session was launched.
- Official references: https://distrosea.com/ ; https://distrosea.com/select/ubuntu/ ; https://distrosea.com/start/ubuntu-24.04-default/

## Google Cloud Shell — promising free authenticated web-preview desktop

- Google's official Cloud Shell pricing page says Cloud Shell is free for users with a Google Cloud account. The official quota documentation lists 50 hours per week, 5 GB of free persistent home storage, automatic termination after 40 minutes of inactivity, and a 12-hour maximum session duration. The VM itself is ephemeral; modifications outside `$HOME` are lost when the VM terminates.
- Google's Web Preview documentation allows HTTP applications on ports 2000–65000 and says the HTTPS proxy restricts access to the signed-in user's account. Port 6080 is within that range. The desktop launcher now detects Cloud Shell's documented `WEB_HOST` variable and prints the corresponding `https://6080-$WEB_HOST` preview URL; otherwise it continues to use the private Codespaces forwarded port.
- This could be a better no-subscription route for a one-hour desktop session than paid browser services. It does not require creating a Compute Engine VM. Do not create a VM, enable paid services, attach billing, or add a payment method for this workflow. If Google requires billing/payment setup before Cloud Shell can start, stop rather than upgrading.
- The desktop launcher has passed a full start/noVNC/VNC/Chrome/cleanup smoke test on a clean GitHub-hosted Ubuntu runner. **A real Cloud Shell session and its Web Preview WebSocket behavior have not yet been tested**, so the Cloud Shell route remains a promising but unverified environment-specific option. Do not enter passport/KYC, banking, payment-account or wallet secrets into the remote desktop.
- Official references:
  - https://cloud.google.com/shell/pricing
  - https://docs.cloud.google.com/shell/docs/quotas-limits
  - https://docs.cloud.google.com/shell/docs/using-web-preview
  - https://docs.cloud.google.com/shell/docs/how-cloud-shell-works
  - https://docs.cloud.google.com/shell/docs/launching-cloud-shell

- Additional compatibility evidence: a recent public project demonstrates a noVNC/VNC bridge through Cloud Shell Web Preview using HTTPS/WSS, and a current Google Codelab documents real-time WebSockets in a Cloud Shell Web Preview app. This makes the noVNC WebSocket path plausible, but still does not replace a real test of this exact launcher in the user's Cloud Shell account.
- Examples reviewed: https://github.com/GDC-ConsumerEdge/gdc-remote-vm-access ; https://codelabs.developers.google.com/visual-commerce-gemini-3-alloydb
- Additional security boundary: Cloud Shell's active Google Cloud CLI identity is available to processes in the shell environment. Because the browser in this desktop runs inside that same environment, do not use this option for third-party personal-account sign-ins, passwords, KYC, banking, payment accounts, or wallets. Keep Cloud Shell for public-page viewing and development only. Use Android Chrome's Desktop site mode or the private GitHub Codespaces desktop for account registration.
- The follow-up smoke run also sets a dummy `WEB_HOST` value and verifies the exact Cloud Shell preview URL is printed, while still checking the VNC banner, noVNC page, Chrome binary, and cleanup. It passed on the updated launcher (workflow run: https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/actions/runs/46297540091). This tests URL construction and the desktop stack on Ubuntu, not a live Cloud Shell proxy.
#### Dedicated Codespaces desktop profile

- The normal `.devcontainer/devcontainer.json` remains a lightweight development workspace and does not auto-start a desktop. A separate `.devcontainer/cloud-desktop/devcontainer.json` is provided for a dedicated GUI Codespace; its `postStartCommand` automatically starts the desktop, and port 6080 is private.
- The README now provides a deep link that preselects this configuration. An existing Codespace can still use the same launcher manually, avoiding the need to create a second Codespace.
- The dedicated config avoids imposing XFCE/Chrome resource use on ordinary development Codespaces. Package checks in the launcher skip apt installation on subsequent starts when dependencies are already present.
- The latest dedicated-desktop configuration smoke run also passed, including verification that both ports 5901 and 6080 stop listening after cleanup (workflow run: https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/actions/runs/46297891364).
- Codespaces idle-timeout nuance: GitHub explicitly says forwarded-port traffic alone does not reset inactivity when no terminal/editor activity is generated. For a one-hour noVNC session, set the user's personal default idle timeout to 90 minutes at https://github.com/settings/codespaces before creating the desktop Codespace, then stop it manually after use. The maximum Codespace lifetime is 12 hours. No background keepalive loop is installed, to avoid silently consuming compute.
- The corrected launcher explicitly assigns Chrome to the Xvfb display (`DISPLAY=:1`). A fresh smoke run then passed the complete startup, noVNC HTTP page, VNC `RFB 003.008` handshake, Chrome version, password-file deletion, process shutdown, and closed-port checks (workflow run: https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/actions/runs/46298361395).
- The final bounded smoke workflow also passed with explicit listener checks, a 15-second noVNC HTTP timeout, VNC banner validation, Chrome version validation, and cleanup (workflow run: https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/actions/runs/46298442018).

## Music review and research participant candidates — 2026-11-29

### Slice the Pie — catalogue only
- Official homepage offers paid music, video, fashion, and survey reviews and advertises cash-out through PayPal, Revolut, Airtm, and gift cards in many regions.
- Worker signup is advertised as free. The public page does not specify the exact supported-country list, Iranian-passport acceptance, Armenia cash-out availability, identity checks, minimum withdrawal, or a public task API.
- The terms and FAQ paths tested during this review returned page-not-found responses. Marketing claims about global survey volume are not treated as guaranteed task availability.
- Keep catalogue-only; check the actual withdrawal choices in an account before spending time on tasks.

Official reference: https://www.slicethepie.com/

### Playlist Push — conditional catalogue candidate
- The official curator program pays per song review, with a stated range of USD 2.50–15 depending on reputation and playlist metrics.
- Requires ownership of at least one Spotify playlist with 1,000+ genuine organic followers and active monthly listeners. It is not an open listening-only task service.
- Payout is to a bank account in supported countries. The official page explicitly lists Iran among 49 countries where the curator program is unavailable because its payout provider cannot reach a bank account. Armenia is not named in that exclusion list, but Armenian bank-account support and acceptance of an Iranian passport are not established.
- Identity verification is part of curator approval. No public task feed was found; review volume depends on playlist genre and artist demand.
- Keep conditional/catalogue-only. Do not treat the platform as usable unless an eligible playlist and supported payout account are both confirmed.

Official reference: https://playlistpush.com/spotify-curator-program

### User Interviews — catalogue only
- The platform lets participants apply to paid research studies, interviews, surveys, and product tests. Its participant page describes profile creation, applications, researcher selection, and payment after completed sessions.
- Its official incentives page says rewards can be sent in more than 200 countries and describes Tremendous-powered options such as prepaid cards, gift cards, and charitable donations. The actual options vary by country; this is not proof that every country can register or receive every reward.
- Armenia-specific participant signup, Iranian-passport acceptance, KYC, and locally redeemable reward choices were not confirmed. No anonymous public study feed was verified.
- Keep catalogue-only until the participant country list and the actual Armenia redemption options are confirmed. Do not count gift-card face value as cash received.

Official references:
- https://www.userinterviews.com/hello
- https://www.userinterviews.com/incentives
- https://www.userinterviews.com/legal/participant-terms-and-conditions

### Music Feedback Pro — not added as a paid worker source
- The site advertises free reviewer signup and paid curator offers, but its published terms do not specify reviewer compensation, who pays reviewers, payout method, payout minimum, or geographic eligibility.
- The £15 campaign fee applies to artists launching campaigns, not to reviewers. Do not confuse artist-side escrow/campaign fees with a guaranteed reviewer wage.
- Do not classify this as a verified paid task source until the operator confirms reviewer compensation and payout terms in writing.

Official references:
- https://musicfeedbackpro.com/
- https://musicfeedbackpro.com/terms
- https://musicfeedbackpro.com/signup


### Respondent — catalogue only
- Official participant page advertises free signup, paid research interviews, surveys, and product tests. It says participants are invited only when their profile matches and most receive approximately 1–3 invitations per month; no public anonymous task feed was verified.
- The platform requires verified identity and phone/email checks. The public materials do not establish Armenia participant eligibility, Iranian-passport acceptance, or which local reward options will be offered to a participant in Armenia.
- Participant help pages state that payments are generally sent through Tremendous eGift Cards, with PayPal available in some cases and not for every study or participant. Most payments are described as taking 7–10 business days after the researcher verifies attendance.
- The participant terms allow Respondent, at its discretion, to deduct a processing fee up to 5% of the incentive or USD 1, whichever is higher. This conflicts with the marketing page's “no fees” wording; treat the terms as controlling until support confirms otherwise.
- Keep catalogue-only until the account's actual reward redemption options, net payout, country eligibility, and identity-document acceptance are confirmed.

Official references:
- https://www.respondent.io/become-a-participant
- https://www.respondent.io/participant-terms-conditions
- https://help.respondent.io/en/articles/11428299-payment-options-for-participants-tremendous
- https://help.respondent.io/en/articles/5528593-resolving-attendance-incentive-payment-issues
- https://help.respondent.io/en/articles/12091943-phone-number-and-email-verification-for-participant-accounts


### Prolific — unavailable from Armenia
- The official participant eligibility article lists supported countries; Armenia is not included. The identity-verification FAQ says a person from an unsupported country can join only if they reside in a supported country and hold a valid identity document issued by that country.
- Prolific's participant page advertises cash payment to PayPal after the initial cash-outs and a USD/GBP 6 withdrawal threshold.
- Because the user's current residence is Armenia, this platform must not be shown as an actionable opportunity unless the residence country changes and valid local identity documentation is available. Do not use a VPN or misstate residence.
- Keep only as an explicitly unavailable catalogue record, not as a live lead.

Official references:
- https://participant-help.prolific.com/en/articles/445007-who-can-participate-in-studies-on-prolific
- https://participant-help.prolific.com/en/articles/445010-verifying-your-identity-faq
- https://www.prolific.com/participants


## Additional platforms supplied by the user — 2026-11-30

The following 13 services were added to the compatibility catalogue as review-only records. Their presence does not mean the account is eligible, a live task exists, or a payout route is usable from Armenia. The current residence, Iranian nationality/passport acceptance, KYC, payout method, fees, and no-deposit condition must be checked separately before any work.

### Clickworker — catalogue only
- Microtasks, data work, content evaluation, and AI-related tasks.
- Publicly described payout options include PayPal, Payoneer, Airtm, SEPA, and ACH, but the methods and minimums depend on the worker's country/account.
- Country registration can be restricted or paused. Armenia access, Iranian-passport acceptance, and a usable withdrawal method are unverified.
- Exclude game-install/test offers and any task requiring a purchase or deposit.
- Official reference: https://www.clickworker.com/

### Preply — conditional catalogue
- Online tutoring marketplace; tutor registration is free.
- The platform's commission model includes 100% commission on a new tutor's first trial lesson with each student; later lesson commission starts higher and decreases with completed hours.
- Payout options include Wise, PayPal, Payoneer, and Skrill, subject to country availability. Direct bank transfer is country-limited.
- Identity verification is required before withdrawal. Iranian-issued identity documents are not accepted under the reviewed identity guidance; acceptance of a valid Armenian residence-country document and a usable payout route must be confirmed before teaching.
- Tutor registration may require the desktop version of the site.
- Official reference: https://preply.com/

### Toptal — catalogue only
- Professional freelance network for specialist roles, not a microtask service.
- Admission is selective and requires screening; passing an application stage is not guaranteed.
- Country eligibility, sanctions screening, identity checks, contract terms, and payout route for an Armenia-resident Iranian national were not confirmed.
- No deposit or paid membership should be purchased to apply.
- Official reference: https://www.toptal.com/

### Paidwork — catalogue only
- Rewards/tasks may include surveys, videos, and offer-wall activities; available offers and withdrawals vary by country.
- Armenia account eligibility, Iranian-passport acceptance, identity checks, and locally usable withdrawal methods remain unverified.
- Filter out game-install/game-testing offers, purchases, deposits, paid trials, and any task that requires misleading engagement.
- Verify the actual minimum withdrawal and net payout shown in the account before spending time on tasks.
- Official reference: https://paidwork.com/

### TranscriptionHub — catalogue only
- Candidate for transcription and audio-to-text work.
- Publicly accessible evidence did not establish Armenia eligibility, accepted identity documents, supported languages for this account, minimum payout, or withdrawal method.
- Verify rates, test requirements, payout terms, and any fees directly from official support before submitting personal data or unpaid samples.
- Official reference: https://transcriptionhub.com/

### Rev — catalogue only
- Transcription, captioning, and subtitle work; public information describes PayPal payouts.
- Applicant acceptance and country eligibility may be restricted or subject to a waitlist. Armenia access and the ability to receive PayPal payouts are unverified.
- Do not assume Persian is an accepted work language; check the current language list.
- Official reference: https://www.rev.com/

### Taskrabbit — excluded from online opportunity feed
- Local, in-person services marketplace rather than remote online work.
- Tasker onboarding, background checks, payment setup, and city availability are country-specific. Armenia service coverage was not confirmed.
- Keep as a documented exclusion unless an active Armenian market and compliant local payout route are established.
- Official reference: https://www.taskrabbit.com/

### Swagbucks — catalogue only
- Rewards and survey platform; PayPal and gift-card redemption depend on country and account.
- Armenia availability, Iranian-passport acceptance, and a usable redemption option are unverified.
- Filter paid offers, purchases, deposits, game-install/test offers, and any activity with an upfront cost.
- Official reference: https://www.swagbucks.com/

### Arise — excluded from actionable feed pending eligibility
- Work-from-home customer-service platform using a Service Partner/business-style model in some markets.
- Country coverage and partner requirements are location-specific; Armenia eligibility and a suitable payout route are unverified.
- Do not register a business, join a paid partner, or incur setup costs without explicit user approval and written confirmation of eligibility.
- Official reference: https://www.arise.com/

### KellyConnect — catalogue only
- Remote customer-support and staffing opportunities, generally tied to specific hiring locations.
- Treat each vacancy as a separate employment opportunity; only consider roles that explicitly accept Armenia residence or worldwide remote work.
- Armenian work authorization, Iranian-passport acceptance, and payout/employment arrangements remain unverified.
- Official reference: https://kellyconnect.com/

### Gaggle — excluded from actionable feed for current profile
- Education/student-safety company with role-specific hiring requirements.
- Reviewed hiring information indicated US-residency/work-eligibility restrictions; Armenia eligibility was not established.
- Do not show as an actionable remote opportunity unless an official vacancy explicitly accepts the user's location and legal work status.
- Official reference: https://www.gaggle.net/

### Omni Interactions — excluded pending removal/confirmation of upfront cost
- Customer-support contractor platform with hardware and location requirements.
- A non-refundable background-check fee of approximately USD 40 was reported in the reviewed onboarding information. This conflicts with the user's no-mandatory-upfront-fee rule.
- Armenia eligibility and accepted payout route are unverified. Do not proceed unless the fee is not required and eligibility is confirmed in writing.
- Official reference: https://omniinteractions.com/

### NexRep — excluded from actionable feed
- Independent-contractor customer-support and sales work limited to specified US states/locations.
- Reviewed onboarding information reported a background-check fee of approximately USD 25.
- Armenia residence and an eligible payout route are not supported by the reviewed requirements; do not pay the fee or attempt to bypass location checks.
- Official reference: https://nexrep.com/

