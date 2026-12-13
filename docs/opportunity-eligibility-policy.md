# Opportunity eligibility and unknown-information policy

This policy is mandatory for the opportunity catalogue, discovery feeds, triage engine, filters, and assistant pipeline.

## Non-negotiable rules

**Unknown is not ineligible.** Keep opportunities with missing or conflicting evidence as `review_required`. Reject only when an authoritative source explicitly confirms a disqualifier that applies to the user's Iranian nationality/passport, sanctions status, or a mandatory upfront cost that violates project rules.

**Do not use IP or Armenia residence as filters.** The user's IP country, current residence country, and possession or absence of an Armenian residence permit must not be used to rank, reject, or hide an opportunity. Do not infer nationality or passport acceptance from IP geolocation or residence. Do not require an Armenian bank account or Armenian-issued residence document as a project-level filter. If a platform's KYC wording is ambiguous, retain the opportunity as `review_required` and record the exact document requirement without automatically rejecting it.

**Passport and identity evidence are separate.** Check whether Iranian passports or Iranian nationals are explicitly accepted or rejected. A general restricted-country list, IP restriction, residence restriction, or local document requirement is not proof that an Iranian passport is rejected. Record official source, exact scope, quote, and check date.

**Payout methods are currency-neutral.** Crypto, bank transfer, PayPal, cards, and other payout methods have no automatic priority or rejection based only on payout type. Evaluate the actual withdrawal route, supported provider/asset/network, minimum withdrawal, fees, payout proof, and mandatory costs. Keep unknown or conflicting facts visible as `review_required`.

## Status handling

- `review_required`: information is unknown, incomplete, conflicting, or not yet supported by adequate evidence. Keep it visible and explain what needs checking.
- `eligible`: never infer this from missing restrictions or from a listing alone. Require verified evidence for relevant passport/KYC, payout, cost, and sanctions conditions, plus required human approval.
- `ineligible`: use only when a reliable, relevant source explicitly confirms Iranian nationality/passport rejection, an applicable sanctions prohibition, or a mandatory deposit/entry fee that violates project rules.

## Required distinctions

- Unknown Iranian-passport acceptance: retain as `review_required`, label «پذیرش پاسپورت ایرانی نامشخص».
- Generic or unclear KYC wording: retain as `review_required`; do not assume a foreign residence permit, local address, or local bank account is mandatory unless the platform explicitly says so.
- Explicit Iranian passport/nationality rejection: `ineligible` only with authoritative evidence and exact scope.
- Unknown phone verification: track separately from KYC and passport acceptance; do not treat an OTP as identity or residence verification.
- Unknown crypto asset, network, wallet destination, or withdrawal path: retain as `review_required`; do not assume usability.
- Fiat-only, PayPal-only, Wise-only, card-only, gift-card-only, or platform-credit-only rewards: retain according to the project's payout preference and current PayPal readiness; do not silently hide them from the catalogue.
- IP country and Armenia residence: never used as eligibility or ranking factors.
- Conflicting or stale evidence: retain as `review_required` until reconciled.

## Product and implementation requirements

1. Catalogue and discovery filters must not hide `review_required` records by default.
2. Unknown values must not be converted into a rejection by assistant prompts, API adapters, ranking, or UI filters.
3. Every review-required record should expose the missing fields and available source links.
4. Never label an unresolved opportunity as verified, eligible, or ready to apply.
5. Human review and user approval remain required before registration, document submission, payment, wallet connection, or application submission.

## Regression coverage

`tests/opportunity-triage.test.mjs` must verify that unknown KYC, Iranian-passport acceptance, and payout conditions remain `review_required`, and that only explicit hard restrictions trigger `ineligible`.
