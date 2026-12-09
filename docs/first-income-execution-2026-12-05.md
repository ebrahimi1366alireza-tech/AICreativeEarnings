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


## Additional candidate review — DareBay (2026-12-06)

Official sources:
- https://darebay.com/en/tasks?auth=signup
- https://darebay.com/en/help/darebay-supported-countries
- https://darebay.com/en/help/darebay-withdrawals
- https://darebay.com/en/help/prizes-and-payouts
- https://darebay.com/legal/terms

Verified from current public pages:
- DareBay is a short-video clipping marketplace. A creator edits client-supplied footage and publishes a clip to TikTok, Instagram Reels, YouTube Shorts or another platform named in the task. A new social account can qualify; no follower minimum or application is stated.
- Registration, browsing tasks and submitting a clip are free. No entry deposit or purchase is stated for creators.
- There is no published country allowlist. The platform's country page says people named on UK, EU or UN restricted lists cannot use it. Its terms say identity verification applies where law requires it. This is not proof that an Iranian passport will pass any individual sanctions or identity review.
- Wallet-backed tasks require the organizer to fund the budget in advance on the platform. Some tasks instead specify direct organizer payment. The platform describes its protection as an internal budget lock, not on-chain escrow.
- Withdrawals from available platform balance are USDT on TON to an external wallet, or Telegram Stars. The published minimum request is 10 USDT; the standard fee is 10% of the requested amount, deducted inside the withdrawal, and the net amount is shown before confirmation. Each withdrawal is manually reviewed; no guaranteed processing time is published.

Status: `review_required`.
Potential fit: AI-assisted short-video editing using footage supplied by the task owner. Blockers: individual acceptance of the user's Iranian identity and sanctions screening are unverified; a TON-compatible wallet is required for USDT withdrawal; task-specific footage rights, publication platform, view threshold, cap, funded budget and payment method must be checked before work. Public posting on the user's social account requires the owner's explicit approval. Do not buy views, inflate metrics, use unlicensed footage, or interact with a task that requires a deposit or purchase.

Official sources checked 2026-12-06:
- https://darebay.com/en/tasks?auth=signup
- https://darebay.com/en/help/darebay-supported-countries
- https://darebay.com/en/help/darebay-withdrawals
- https://darebay.com/en/help/prizes-and-payouts
- https://darebay.com/legal/terms


## Live first-income recheck — 2026-12-09

This recheck uses current public listing pages. It does not establish the owner's account eligibility or authorize account creation, identity submission, wallet connection, or social publishing.

### Current task-level findings

1. **DareBay — Ready-made videos for an English-language offer on Facebook Reels**
   - Live listing: https://darebay.com/en/tasks/narezki-pod-angloyazychnyy-offer
   - Public task page shows a funded task budget of USD 50,000, USD 2 per 1,000 validated views, first-view earning, and a per-video cap of USD 500. It uses organizer-provided video materials; the creator connects a Facebook Reels account, posts the clip with the task caption and link in the first comment, and submits through DareBay.
   - DareBay's public task catalogue currently shows this as the only live task; the other eight listed tasks are finished or closed. The listing is for an English-language offer, not food content, and the user would need to decide whether to publish it from a connected Facebook account. Do not assume the existing chef page is suitable.
   - DareBay says joining is free and has no country list, but excludes people on sanctions lists. Withdrawals are USDT on TON, minimum 10 USDT, with 10% deducted from the withdrawal request and manual review. No guaranteed approval or processing time is published.
   - Status: `review_required`; best currently visible task-level lead for a no-deposit video workflow, but not yet owner-approved or verified for Iranian identity/sanctions screening. Before any start: owner approval to create/use an account, connect the Facebook account and publish this English-language offer; confirm exact payout wallet/network and account eligibility. No paid promotion, wallet funding, or deposit.

2. **Superteam Earn — Corium X thread/article bounty**
   - https://superteam.fun/earn/listing/write-the-best-x-thread-or-article-about-corium
   - Current public page shows 350 USDC total prizes (200/100/50), Global, submissions open, deadline 2026-12-14. It requires a free Corium account, an original X thread/article and quote-repost. Crucially, the sponsor explicitly says AI-generated entries will be disqualified. It is competitive, requires a public X account, and is not an appropriate AI-produced submission.
   - Status: `not_selected` for this workflow; do not use AI to write or submit the entry.

3. **Superteam Earn — Anna AI Messenger X bounty**
   - https://superteam.fun/earn/listing/create-an-engaging-x-thread-introducing-anna-ai-messenger-1
   - Current page shows 250 USDC total prizes (150/75/25), Global, deadline 2026-12-28, and 1,092 submissions. It requires following three X accounts, a public English thread of at least three posts and an original visual. The brief says avoid generic or AI-generated threads.
   - Status: `not_selected`; high competition and explicit originality constraint make it a poor first-income bet.

4. **Superteam Earn — Raenest Global Bounty**
   - https://superteam.fun/earn/listing/the-raenest-global-bounty-writing-video-and-animation/
   - Current page shows a 13,000 USDC prize pool, but participation requires a Raenest account, product-use evidence, a referral code, and publishing across multiple public social platforms. The brief rewards qualifying referrals and first transactions; account acceptance and practical eligibility for this profile are not established.
   - Status: `not_selected` under the no-upfront-cost rule until it is proven that qualifying product use requires no deposit, and the account/KYC/payout route is verified.

### Execution priority

- First investigate DareBay's account and sanctions-screening eligibility without submitting personal information; if eligible, present the exact account-connection and Facebook-publication step for the owner's approval.
- In parallel, obtain written confirmation from Microworker.app that an Iranian passport with an Armenian residential address can pass worker cash-out review, and whether an Armenian tax number is required. Keep it `review_required` until support confirms.
- Keep Superteam Earn's Iran regional feed connected for discovery, but do not treat regional visibility as citizenship/KYC/payout approval.
- Never report prize pools, view estimates, pending platform balances, or unapproved work as earned income. First-income completion still means one accepted task and one confirmed wallet receipt.

Official pages checked 2026-12-09:
- https://darebay.com/en/tasks?auth=signup
- https://darebay.com/en/tasks/narezki-pod-angloyazychnyy-offer
- https://darebay.com/en/help/darebay-supported-countries
- https://darebay.com/en/help/darebay-withdrawals
- https://superteam.fun/earn/opportunities/iran-bounties
- https://superteam.fun/earn/listing/write-the-best-x-thread-or-article-about-corium
- https://superteam.fun/earn/listing/create-an-engaging-x-thread-introducing-anna-ai-messenger-1
- https://superteam.fun/earn/listing/the-raenest-global-bounty-writing-video-and-animation/
