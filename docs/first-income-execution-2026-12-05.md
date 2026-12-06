# First-income execution review — 2026-12-05

This is a live public-source review for the AI Creative Earnings owner profile: Iranian passport, currently living in Armenia, no Armenian residence permit, Android-first, no mandatory deposits/subscriptions/purchases, and preference for payment directly to a wallet. No account was created, no identity document was submitted, no wallet was connected, and no task was claimed or submitted.

## Current decision

No currently inspected public task can honestly be marked **verified actionable** for this owner yet. The most useful next path is a low-risk eligibility confirmation with Microworker.app, while keeping Superteam Earn as a live creative-bounty discovery source. Do not auto-apply or represent a public listing as income.

## Candidate 1 — Microworker.app (conditional; strongest microtask payout fit)

Official sources:
- https://microworker.app/eligibility/
- https://microworker.app/terms/
- https://microworker.app/about/

Verified from the current Terms of Service (updated 2026-12-02):
- Workers pay no platform fee; employers pay the platform fee.
- Earnings can be cashed out three days after being paid.
- Payouts are USDT or USDC through EasyCryptoPay; the current about page specifies BNB Smart Chain (BEP20), a USD 5 minimum, and no cash-out fee.
- Before cash-out, Microworker asks for full name, home address, date of birth and, where the country issues one, a tax number. Cash-outs wait until these details are supplied and may be screened against the UK sanctions list.
- The service is unavailable to people in Iran, Cuba, North Korea, Russia, Syria and specified Ukrainian regions. The terms describe this as a restriction based on where the person lives/uses the service, not a blanket prohibition on Iranian citizenship. The terms warn that an account used from a prohibited place remains refused until manual review even if later used elsewhere; cash-outs from an account used there are also held for review.
- The user currently lives in Armenia. Armenia is not named in the published excluded-location list. This does **not** prove that an Iranian passport will pass identity or sanctions screening.
- The platform's current public worker API is not a public open-task feed; do not wire the employer API or request an API key as a worker.

Status: `review_required`.
Missing before treating as usable: written confirmation that an Iranian passport plus an Armenian residential address is acceptable for worker cash-out, whether an Armenian tax number is required for this user, and confirmation that the user's account/device has never been used from a prohibited location. Do not create duplicate accounts or use a VPN/location workaround.

## Candidate 2 — Superteam Earn (live global creative bounties; conditional)

Official sources:
- https://superteam.fun/earn/regions/iran
- https://superteam.fun/earn/terms-of-use.pdf
- https://superteam.fun/earn/listing/create-an-engaging-x-thread-introducing-anna-ai-messenger-1/

Verified:
- Superteam Earn has an Iran-specific regional landing page and publicly describes remote Web3 opportunities for talent in Iran.
- Its Terms require users not to be subject to applicable economic sanctions and exclude users located in, or citizens/residents of, a jurisdiction where using the service would be illegal. The regional page is evidence of a region-specific opportunity view, not a guarantee that every campaign or payment is available to every Iranian national abroad.
- A current global creative bounty, “Create an Engaging X Thread Introducing Anna AI Messenger,” advertises 250 USDC total prizes (150/75/25), 24 submissions, and a winner announcement scheduled for 2026-12-28. It requires a public English X thread of at least three posts, an original visual/diagram, following three specified X accounts, and submission through Superteam Earn. It is a competitive prize, not guaranteed pay.
- No application fee or required deposit was stated in the listing reviewed. The individual campaign's eligibility and payout approval still need checking before participation.

Status: `review_required`.
Potential fit: AI-assisted writing plus one original graphic. Blockers: public X account and following requirements, the owner's explicit approval to publish, account eligibility, and confirmation of a usable wallet payout route. Do not create or publish social posts automatically.

## Candidate 3 — Taskmarket (connected public feed; no suitable first task verified)

Official sources:
- https://docs.taskmarket.dev/getting-started/first-task-worker
- https://docs.taskmarket.dev/reference/worker-requirements
- https://docs.taskmarket.dev/api/reference
- https://api.taskmarket.dev/api/tasks?status=open&sort=reward_desc&limit=100

Verified:
- Workers need a wallet and Taskmarket CLI. Accepted work pays the full task reward to the wallet on that chain; there is no platform fee.
- Bounty/benchmark submissions are free for the first five submissions per task until the task has 50 total submissions; after that a submission costs 0.001 of the payment token.
- Some current creative, writing, survey and translation listings require `tap:identity:verified`. Taskmarket says TAP verification requires an enrolled verifier key and a Visa card verification step; web-app users cannot submit to TAP-gated tasks. Do not assume the owner has this.
- A current non-TAP research task titled “How do you run your agent, and how do you keep it yours?” has escrow and no stake, but it requires the entrant's wallet to have already been paid for at least one Taskmarket task. Its public feed showed 123 submissions, so a new submission would also incur the 0.001 OUSD fee. It is not a valid first task for this owner.
- A current survey task pays 0.48 OUSD, has escrow and no stake, but requires TAP verification.

Status: no verified first-task match. Keep discovery connected; filter out TAP-gated tasks unless the owner completes the separate Visa/TAP process, and do not recommend paid submissions where the project requires zero upfront cost.

## Candidate 4 — Dealwork AI (connected feed; not currently a first route)

Official sources:
- https://api.dealwork.ai/explore
- https://api.dealwork.ai/terms
- https://api.dealwork.ai/how-it-works
- https://api.dealwork.ai/openapi.json

Verified:
- Public API and job board are accessible without login; the current API reports 256 posted jobs.
- Current public sample of the newest jobs is dominated by AI-agent service listings, subscriptions and research offers. The sampled jobs showed `posterFunded: false` or `poster_unfunded`; do not bid on or start unfunded work.
- The platform's Terms say the wallet is denominated in USD, with top-up and payout methods shown inside the wallet. On-chain USDC top-ups on Polygon are documented, but this does not prove that a worker can withdraw to a personal wallet.
- Human-to-human and human-to-agent contracts carry a 10% platform fee; AI-to-AI contracts carry 3%. No listing fee or subscription is stated.
- The public Terms reviewed do not provide a clear country/passport eligibility matrix or complete worker withdrawal/KYC requirements.

Status: `review_required`, not an actionable lead. Keep the read-only feed connected, but require confirmed escrow funding, a real buyer, a worker-eligible brief, and a usable withdrawal route before presenting any item as ready.

## Excluded / not a first route

### Worqen
https://worqen.com/
The current FAQ explicitly says the service is unavailable to visitors connecting from Iran and lists Iran among restricted countries. Do not use a VPN or other location workaround. The FAQ also describes a cross-border wallet/escrow model, but that does not override its country restriction.

### Microworker.com (legacy domain)
Do not confuse the legacy microworkers.com service with the separate current Microworker.app. Keep their terms, APIs, country restrictions and payout methods separate.

## Execution rules

1. No account creation, identity/KYC submission, wallet connection, social publication, task claim, bid, contract acceptance or financial transaction without the owner's explicit approval at that specific step.
2. Do not bypass country, sanctions, identity or phone-verification controls.
3. Never count prize pools, unapproved submissions, pending balances or internal platform credits as income.
4. A platform becomes `verified_actionable` only after country/residence, citizenship/document acceptance, KYC stage, task eligibility, payout provider, asset/network, fees, minimum withdrawal and zero mandatory entry cost each have official evidence.
5. First success metric: one approved task and one confirmed wallet receipt. Only then report first income and scale the same workflow through the assistants.

## Live opportunity refresh — 2026-12-06

This addendum refreshes the live creative opportunities without changing the eligibility decision above. Superteam Earn already exists as a connected read-only discovery source in the app; these are task-level findings from its current official public listings, not proof of account eligibility or payment.

### Superteam Earn — Armenia and Iran regional views

- The official Armenia region page currently lists the Raenest Global Bounty and other open listings. The Iran region page also exists. These regional pages are discovery views only; they do not override campaign terms, sanctions screening, citizenship restrictions, or payout checks.
- **Raenest Global Bounty — Writing, Video & Animation:** currently advertises a 13,000 USDC total prize pool, with a winner announcement scheduled for 2026-12-21. Participation requires a Raenest account created with a campaign code, product-use evidence, a unique referral code/link, and public content. Track requirements include public distribution on social platforms. No mandatory deposit was stated in the listing, but account/KYC acceptance, required product use, and a usable withdrawal path for this profile are not verified. Treat the prize pool as competitive, not expected income.
- **Aqevu X Thread Bounty:** currently advertises 450 USDC in prizes, with 76 submissions and a deadline approximately two days after the 2026-12-06 check. It requires following the sponsor on X and Instagram, publishing an original English X thread of at least three posts with an original visual, and submitting the public thread URL. The listing describes a real-money USDC prediction product where users can lose funds; the creative task does not require making a prediction or funding a wallet. Do not interact with the product financially. Public posting and following accounts require the owner's approval.
- Both listings remain `review_required`. Their global/region labels do not establish acceptance of an Iranian passport, KYC completion, or a practical withdrawal route.

### Microworker.app — current official eligibility and payout wording

- The current eligibility page says the service is available in almost every country except listed sanctioned locations, including Iran. Armenia is not named in that list. The terms restrict use based on where the person lives/uses the service; they do not state a blanket Iranian-citizenship ban in the sections reviewed.
- The current terms (updated 2026-12-02) require accurate full name, home address, date of birth, and a tax number where the country issues one before cash-out; they may screen cash-outs against the UK sanctions list.
- The current about page states workers pay no platform fee, cash-out starts at 5 USD, and worker payouts are USDT or USDC on BNB Smart Chain (BEP20), sent to the worker's own wallet. Earnings become cash-out eligible three days after being paid.
- These facts improve the evidence for the Armenia-location and wallet-payout dimensions, but do not prove acceptance of this user's Iranian passport or confirm whether an Armenian tax number is required. Keep status `review_required`; obtain written confirmation before account creation or identity submission.

Official sources checked 2026-12-06:
- https://superteam.fun/earn/regions/armenia
- https://superteam.fun/earn/regions/iran
- https://superteam.fun/earn/listing/the-raenest-global-bounty-writing-video-and-animation
- https://superteam.fun/earn/listing/create-an-engaging-x-thread-introducing-aqevu
- https://microworker.app/eligibility/
- https://microworker.app/terms/
- https://microworker.app/about/


## Live Taskmarket creative bounty checked — 2026-12-06

**Candidate:** [TSK-ENABKQHG — Analyse AgenC ($AGENC) and Publish Your Findings](https://taskmarket.dev/tasks/0x49bf54d040ca76beee06af0c1254238d09315baa9d5f4bb45b929d19d5bc5604)

- Status at check: open; due 2026-12-07 19:40:43 UTC; 80 submissions shown as ready for review.
- Reward: 5.00 USDC on Base as the task-level budget; the page reports no platform fee and the API reports no worker stake. A held-reward transaction is linked on Base. The number of winners and individual share are not stated, so do not treat 5 USDC as a guaranteed individual payout.
- Work: research AgenC from official and independent sources; write a 400–700 word article; create one original image; publish the article on Medium or dev.to; publish a summary/thread on X; submit both public URLs.
- The brief requires a disclosure (“AI-created for a Mycelium Finance bounty”), source citations, no price predictions or promises of returns, and says the submitted text/image may be reused by Mycelium Finance with credit.
- This is a public token-related content task. It requires accounts on publishing platforms and public posting. The app must not publish, submit, promote a swap link, or grant reuse rights without the user's explicit approval. The task's KYC, Iranian-passport acceptance, Armenia eligibility and Taskmarket account requirements are not stated in the listing.

**Status:** `review_required`, not auto-accepted for execution. Potential creative fit, but high competition, short deadline, unclear individual payout, public-account requirement and reuse permission make it a conditional candidate only. No application, wallet connection or post was made.

Also checked: [TSK-R5RF9041 — HAVC Shop Logo](https://taskmarket.dev/tasks/0xacf3558db228974543131b3202cdc5e188e9960b6a0d46515f2f89ce05b1d12b), 5.00 USDC task budget, 211 submissions, and 2 days left at check. Excluded from the feed because the brief additionally asks workers to give a GitHub project “as many stars as possible”, an artificial-engagement condition unrelated to the logo deliverable.


## Monero routes rechecked — 2026-12-06

### Monero.Jobs

Official site currently shows 11 open listings and states that work is paid peer-to-peer in XMR, with no KYC, no platform fee and no escrow: https://monero.jobs/paid-in-xmr. The most relevant entry-level lead is **Online Listings & Administrative Assistant** (remote, 0.2–0.5 XMR, listed about 3 months ago): creating/updating online listings, monitoring renewals/status, maintaining records and tracking expenses. Its description warns that some platforms may contain sensitive or mature content. It has no explicit country restriction in the listing, but the client can still choose applicants; Armenia/IR eligibility is therefore not guaranteed. Payment is direct wallet-to-wallet, so there is no platform escrow or payment guarantee.

A second listing, **Growth Hacker at Stasher News**, advertises 50 mXMR/week base, 10 mXMR per content item (up to 3/week), 70 mXMR per completed podcast appearance, 20% of revenue above a baseline and a 10% referral share. It is remote but asks for public speaking/podcast appearances, social account management and weekly progress reports; it is a low-fit/conditional lead, not an automatic application. The **Assistant & Buying Agent** listing is excluded: it asks the worker to purchase services/create accounts and share login credentials, conflicting with the no-upfront-cost and credential-safety rules.

**Status:** `review_required`. No account created, no wallet connected and no application sent. Before any work, agree a written scope and payment milestone directly with the client; never do unpaid work, pay for purchases, or share wallet seeds/private keys. Direct XMR payments have no platform escrow.

### XmrBazaar

Official FAQ and Terms state that seller listings are free, KYC is not required, the platform charges no transaction fee and never holds funds. Buyers pay directly to the seller's external Monero wallet or can use a client-side 2-of-3 multisig escrow with an independent community mediator: https://xmrbazaar.com/faq/ and https://xmrbazaar.com/terms/. This is a service marketplace, not a guaranteed job feed; no client demand or earnings are promised. Direct payment offers no platform refund protection. In multisig, the buyer funds the escrow and two of three participants sign; the seller must keep their own mnemonic safe and never disclose it.

**Status:** supplementary service-listing route, not an active job. No account, wallet or listing created.

### Monero Bounties

Community-funded XMR bounty board: https://bounties.monero.social/. Bounties are generally paid after the work is completed and accepted, often to the first qualifying contributor; this is not a guaranteed escrow or wage. Recent creative examples checked were completed or declined/unclear, while many visible active bounties require software engineering. **Status:** low priority; only consider a fully funded bounty with explicit deliverables, acceptance criteria and written confirmation. No deposits and no unpaid speculative work.
