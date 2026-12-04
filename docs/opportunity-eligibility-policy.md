# Opportunity eligibility and unknown-information policy

This policy applies to the opportunity catalogue, discovery feeds, triage engine, filters, and assistant pipeline.

## Non-negotiable rules

- **No payout-asset priority.** Crypto, fiat, and other legitimate payout routes are evaluated equally. Record the exact provider, asset, network, withdrawal route, fees, and minimums where applicable. A platform offering both crypto and fiat is classified as `multiple`, with evidence required for each advertised route. Never reject an opportunity merely because it is not crypto.
- **Unknown is not ineligible.** Unknown or conflicting country, citizenship, KYC, payout, fee, minimum-withdrawal, or identity-document requirements remain `review_required` and stay visible.
- **No mandatory entry cost.** A confirmed mandatory deposit, purchase, activation fee, or subscription required to access work is `ineligible`.
- **Evidence before eligibility.** A listing, a secure URL, or an assistant's opinion is not proof. `eligible` requires relevant official evidence for the actual condition, current applicability, and human approval.
- **No evasion.** Never bypass geographic, sanctions, identity, KYC, or platform restrictions through VPN concealment, false information, rented accounts, or another person's identity.
- **No autonomous external actions.** Registration, identity submission, applications, contract acceptance, public posting, client delivery, wallet signatures, purchases, and financial transactions require explicit user approval at the relevant step.

## User-specific checks

Assess nationality and residence independently. The current review profile is Iranian citizenship with residence in Armenia and no Armenian residence permit. Do not assume that accepting Armenian residents means accepting an Iranian passport, or vice versa.

For identity checks:
- Explicit acceptance of Iranian-issued identity documents may satisfy the document-type question, but does not prove country eligibility or account approval.
- Explicit requirements for a foreign residence permit, local tax ID, or local bank statement are disqualifying when the user cannot provide that document. A proof-of-address or utility-bill requirement is a separate fact: keep it `review_required` until the user confirms whether an acceptable document is available. Never infer that lacking a residence permit also means lacking proof of address.
- Generic or unclear identity wording remains `review_required`.

## Status handling

- `review_required`: unknown, incomplete, conflicting, stale, or not adequately evidenced. Keep visible and explain missing checks.
- `eligible`: only after relevant official evidence supports the required conditions and the user has approved the decision.
- `ineligible`: only when reliable, relevant evidence confirms a disqualifying restriction or mandatory entry cost.

## Required distinctions

- Unknown KYC or identity-document wording: `review_required`.
- Unknown Iranian-passport acceptance: `review_required`.
- Unknown Armenia/residence-country eligibility: `review_required`.
- Unknown payout method, provider, asset, network, or withdrawal route: `review_required`.
- Unknown fees or minimum withdrawal: `review_required`.
- Explicit rejection of Iranian citizenship or explicit blocking of the residence country: `ineligible`, with source evidence.
- Mandatory deposit, purchase, activation fee, or subscription: `ineligible`, with source evidence.
- Fiat-only, crypto-only, or another payout type is not by itself a rejection. Evaluate practical accessibility, identity requirements, fees, minimums, and withdrawal route.

## Product and implementation requirements

1. Do not hide `review_required` records by default.
2. Do not convert unknown values into rejection in adapters, ranking, assistant prompts, or UI filters.
3. Show missing evidence and source links for every review-required record.
4. Do not label unresolved opportunities verified, eligible, or ready to apply.
5. Keep expected, pending, awarded, and received earnings distinct. Only verified received payments count as received income.
6. Keep human approval before external registration, document submission, payment, wallet connection, or application submission.

## Regression coverage

`tests/opportunity-triage.test.mjs` must verify unknown facts remain `review_required`, fiat and crypto routes are treated equally, and only explicit restrictions or mandatory entry costs trigger `ineligible`.
