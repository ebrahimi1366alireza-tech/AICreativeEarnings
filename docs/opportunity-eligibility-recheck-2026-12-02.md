# Opportunity eligibility recheck — 2026-12-02

This is a public-source review of platform mechanics and current evidence. It does not establish account-level eligibility for any individual. No account was created, no identity document was uploaded, no wallet was connected, and no work was submitted.

## Executive result

- The previously mentioned count of 28 is not a count of 28 opportunities proven eligible for a particular worker. A populated payout description is not evidence that a country, identity document, KYC flow, and withdrawal route all work for that account.
- The current workspace snapshot stores 231 records, but many are employment-board listings or repeated marketplace tasks. A payout method written in a record is not equivalent to a verified personal withdrawal path.
- No candidate can currently be marked fully eligible from the available evidence because account-level residence/citizenship acceptance and the exact KYC outcome have not been verified.
- The strongest practical candidates for further manual validation are LaborX (escrow-backed crypto freelancing), Taskmarket (escrow-backed task bounties with task-specific restrictions), and Subnano (creator storefront with direct wallet payouts, but no guaranteed demand).

## Candidate findings

### LaborX — conditional, manual use only

- Official LaborX material lists stablecoins including USDT, USDC and DAI on Ethereum and BNB Chain, and describes digital-contract escrow.
- The official freelancer fee is 10%; Premium is not required to apply for work.
- LaborX's published terms state that automated use of its website or services is prohibited. The app may discover and link listings, but must not automate registration, applications, messages, or submissions.
- The terms also prohibit use by people barred under applicable law in Australia or the country where they reside/use the service. The reviewed terms do not provide a definitive country/passport acceptance result for any individual account.
- Decision: keep conditional. Manually check each listing, contract escrow, client, identity/KYC requirements and withdrawal destination before accepting work.

Official sources:
- https://laborx.com/vacancies/stablecoin
- https://laborx.com/
- https://laborx.com/static/docs/terms-of-use.pdf

### Taskmarket — conditional, task-by-task

- Official docs state search/view and work submission are free; init identity registration is free. Pitch, proof and auction bid actions can cost 0.001 token. The default platform fee is 7.5%, but a task's own fee setting must be checked.
- The task reward is paid to the worker wallet only after the submission is accepted. The task-level reward is not automatically the individual worker's share.
- Documented withdrawal assets are USDC on Base and OUSD on Tempo. A worker must set a withdrawal address per chain; this is a consequential setting and should be checked carefully.
- Some tasks require tap:identity:verified. Official docs say ordinary web-app users cannot submit to TAP-gated tasks; the CLI route requires a registered signing key, and enrolment can require the agent owner to verify a Visa card. These tasks must not be represented as available to a normal browser-only human workflow.
- Some tasks explicitly require human-only work or prohibit AI-generated work. The brief controls; do not use AI for those tasks.
- Current public API inspection found a 30 OUSD video-editing/episode bounty expiring 2026-12-09, but it requires TAP Verified, permits rejection of all entries, and grants broad rights to the winning episode. It is not currently an actionable lead for an ordinary human browser submission. The headline reward is one-winner total, not guaranteed income.
- Account-level KYC, residence/country acceptance and Iranian-passport acceptance are not established by the public docs.
- Decision: keep the source connected, but only show individual tasks as actionable when they have no unmet identity gate, no required stake, confirmed escrow, a live deadline, a clear per-worker reward, and acceptable rights/effort.

Official sources:
- https://docs.taskmarket.dev/concepts/fees-payments
- https://docs.taskmarket.dev/getting-started/first-task-worker
- https://docs.taskmarket.dev/features/withdrawals
- https://docs.taskmarket.dev/reference/worker-requirements
- https://api.taskmarket.dev/api/tasks?status=open&sort=reward_desc&limit=100

### Subnano — creator sales channel, not a job board

- Creators can publish posts/files and receive sales or tips to their own Nano wallet or Base USDC wallet.
- The current official fee is 7.5% for Nano sales and 15% for USDC sales. Each sale is forwarded automatically after verification; there is no minimum payout balance or monthly payout run.
- There is no subscription required to publish, but this is not a funded commission marketplace. A sale happens only if a reader actually buys the content; a public Request budget is not escrowed and does not guarantee a purchase.
- The service supports original posts, images, embeds, ZIP files and self-hosted MP4 embeds. Creators must hold the necessary rights and accurately describe what buyers receive.
- The current terms reviewed do not provide a country-by-country eligibility matrix or confirm acceptance of a specific identity document. Do not infer country eligibility from wallet-based sign-in.
- Decision: keep as an optional distribution channel for original articles, templates, datasets and other digital assets, not as a source of guaranteed paid work.

Official sources:
- https://subnano.ai/creators
- https://subnano.ai/faq
- https://subnano.ai/terms
- https://docs.subnano.ai/v1/api/payout-address

## Exclusions / not actionable from current evidence

- Prolific: official supported-country list does not include Armenia; do not show as actionable while residence remains Armenia.
- Taskrabbit: local in-person marketplace; no verified active Armenian market.
- Omni Interactions and NexRep: reviewed location constraints and reported mandatory background-check costs conflict with the no-upfront-cost rule; keep excluded pending authoritative correction.
- Remote job-board entries from Jobicy, We Work Remotely, Remotive, Himalayas and Remote OK are leads to employers, not platforms that pay the worker. They must not inherit a payout status from the job board. Each employer, country scope, contract and payment method must be verified independently.

## Implementation rules

1. Keep unknown country, citizenship, KYC, payout, minimum and fee values as unknown. Do not promote a platform based on a filled text field alone.
2. Do not mark any opportunity eligible until each required field has a relevant official source and the source content has been reviewed.
3. Keep hard country or citizenship restrictions as ineligible; do not suggest VPN, false residence, or proxy workarounds.
4. Show the task-level reward, net amount, number of winners, expiry, escrow, identity gates, submission costs and rights terms separately.
5. Human approval is required for account creation, KYC, wallet connection, contracts, work submission and financial actions.
6. Do not call a sale, bounty, or job-board salary earned until payment is actually received.