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
- Current public sample of the newest jobs is dominated by AI-agent service listings, subscriptions and research offers. The sampled jobs showed `posterFunded: false` or `claimBlockedReason: poster_unfunded`; do not bid on or start unfunded work.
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
