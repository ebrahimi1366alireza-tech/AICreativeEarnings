# Assistant Quality and Evidence Framework

Status: implementation baseline / review required  
Owner scope: AI Creative Earnings opportunity discovery and its five assistants.

## Goal
Make the system independently careful: it must discover opportunities across platform categories, separate facts that are often conflated, cite evidence for every material claim, and detect its own uncertainty before presenting a recommendation.

## Required platform coverage
Treat browser games and reward games as a first-class discovery category alongside creative freelance work, microtasks, creator platforms, and crypto bounty marketplaces. Do not restrict discovery to freelance/request source types.

## User fit dimensions (never merge)
- Nationality / citizenship
- Residence country and residence-document status
- Current IP country
- Passport issuing country and explicit passport acceptance
- Phone country and phone-verification stage
- KYC stage: none, signup, before work, withdrawal, threshold, risk review, or unknown

A generic restricted-country/IP list is not proof that a passport issued by that country is rejected. Reject on passport grounds only when authoritative evidence explicitly identifies the passport, identity document, or nationality scope.

## Signup, work, and withdrawal are separate gates
Record requirements independently for account creation, task access/earning, and withdrawal. A KYC requirement only at withdrawal is not an automatic rejection. Capture the trigger, threshold, supported documents, and whether the platform can hold funds pending review.

## Wallet and payout verification
Record internal wallet presence, exact withdrawal page evidence, assets, networks, minimum per asset/network, platform fee, network fee, and direct external-wallet availability. An internal balance or wallet is not proof of payment.

Independent payout evidence:
1. Prefer a TXID and public block-explorer URL.
2. If no TXID is available, require at least two dated, detailed firsthand reports identifying asset, amount, source URL, and withdrawal experience.
3. Label community reports as community-reported, not independently transaction-verified.
4. Search for successful and failed/held withdrawals; preserve both.
5. A platform's own payment counter or marketing claim is not independent evidence.

## Costs
Track mandatory deposit, activation purchase, subscription, stake, and withdrawal-unlock fee separately. A mandatory upfront payment or withdrawal-unlock fee is a disqualifier under the user's policy. Network fees are not the same as platform entry costs; record them separately.

## Evidence contract
Each material fact must carry:
- status: confirmed / contradicted / unknown
- source type: official / community report / on-chain explorer
- source URL, quote/snippet, checked date, scope, confidence

Unknown remains review_required. Conflicting evidence remains review_required. The deterministic gate may produce eligible_candidate only; a human-reviewed, current, account-specific decision is still required.

## Model-processing consent
Scheduled opportunity jobs run once per 30 minutes from 08:00 through 19:30 Armenia time (UTC+4), and may use the five model advisers only after all five persistent assistant consent switches are granted. Discovery itself queues work only for such owners, and the worker re-checks all five grants immediately before processing each job. Revoking any switch blocks external model calls. The model receives only the role-specific, minimized opportunity and creative brief fields; passport, nationality, residence, personal KYC details, account identifiers, wallet addresses, transaction IDs, and exact financial/payment evidence are excluded. The five model outputs remain advisory and cannot approve eligibility, accept work, upload or send deliverables, or claim received income.

## Five-assistant quality loop
1. Opportunity Triage: classify platform/category and collect all evidence dimensions.
2. Creative Producer: determine whether the task is genuinely executable with available tools and no prohibited spend.
3. Quality Reviewer: challenge unsupported claims, scope mismatches, stale evidence, and contradictions.
4. Delivery Assistant: verify submission route, deliverable, acceptance criteria, and irreversible actions.
5. Earnings Auditor: independently re-check reward, wallet route, threshold, fees, and payout proof.

Each assistant must return evidence references, unknowns, contradictions, and a confidence level. Downstream assistants may flag an upstream conclusion but may not silently promote unknown to confirmed.

## Regression tests
- Generic restricted-country list does not imply Iranian passport rejection.
- Explicit Iranian passport/nationality rejection is a hard stop.
- KYC at withdrawal is not automatically disqualifying.
- Internal wallet without independent payout proof stays review_required.
- Two detailed firsthand reports are community evidence, not chain-verified proof.
- Mandatory deposit/subscription/withdrawal-unlock fee rejects.
- Unknown IP, residence, phone, KYC, payout, threshold, or fees never becomes eligible.
- Browser-game discovery must be covered (RollerCoin is the initial regression fixture).

## Current technical limitation
This framework validates evidence shape and decision gates. It does not itself browse the web, inspect authenticated in-account Wallet/Withdraw pages, or prove a user's ability to access a platform. The worker's existing LLM adapter has no web access and must not be described as conducting live research. A research adapter and a dedicated platform_review pipeline branch are separate implementation tasks.
