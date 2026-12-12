# Opportunity eligibility and unknown-information policy

This policy is mandatory for the opportunity catalogue, discovery feeds, triage engine, filters, and assistant pipeline.

## Non-negotiable rules

**Unknown is not ineligible.** For identity verification, accept only Iranian-issued identity documents. Explicit requirements for non-Iranian documents or local foreign documents (such as a foreign residence permit, local proof of address, local tax ID, or local bank statement) are disqualifying. Generic or unclear document wording remains `review_required` until clarified.\n\n**Payout methods are currency-neutral.** Crypto, bank transfer, PayPal, cards, and other payout methods have no automatic priority or rejection based only on payout type. Evaluate each route using official evidence for provider availability, withdrawal path, the user's country, Iranian-issued identity/KYC acceptance, fees, minimum withdrawal, and any mandatory costs. Unknown or conflicting facts remain `review_required`; never infer that a payout route is usable. If KYC requirements, Iranian passport acceptance, country of residence, payout method, fees, minimum withdrawal, or any other eligibility condition is unknown or lacks sufficient evidence, keep the opportunity visible in the catalogue with `status: review_required`. Show a clear risk/review label such as «احراز هویت نامشخص» or «نیازمند بررسی شرایط کشور». Do not silently drop it from discovery results.

## Status handling

- `review_required`: information is unknown, incomplete, conflicting, or not yet supported by adequate evidence. Keep it visible and explain what needs checking.
- `eligible`: never infer this from missing restrictions or from a listing alone. Require verified evidence for the relevant conditions and the required human approval.
- `ineligible`: use only when a reliable, relevant source explicitly confirms a disqualifying restriction, such as Iranian citizenship being rejected, the user's residence country being blocked, or a mandatory deposit/entry fee that violates project rules.

## Required distinctions

- Unknown KYC or unclear identity-document wording: retain as `review_required`, label «نوع مدرک احراز هویت نامشخص».\n- Explicit non-Iranian identity/residency/address/tax/bank document requirement: `ineligible`. Iranian-issued identity documents only.\n- Confirmed payout route that is unavailable to the user's country or requires disallowed identity documents: `ineligible` only with official evidence.\n- Unknown crypto asset, network, wallet destination, or withdrawal path: retain as `review_required`; do not assume usability.\n- Fiat-only, PayPal-only, Wise-only, card-only, gift-card-only, or platform-credit-only rewards: exclude from the actionable income queue.
- Unknown Iranian-passport acceptance: retain as `review_required`, label «پذیرش پاسپورت ایرانی نامشخص».
- Unknown Armenia/residence-country eligibility: retain as `review_required`, label «شرایط کشور محل اقامت نامشخص».
- Unknown payout or withdrawal route: retain as `review_required`, label the payout uncertainty.
- Explicitly rejected Iranian citizenship or explicitly blocked residence country: mark `ineligible` only with source evidence.
- Conflicting or stale evidence: retain as `review_required` until reconciled.

## Product and implementation requirements

1. Catalogue and discovery filters must not hide `review_required` records by default.
2. Unknown values must not be converted into a rejection by assistant prompts, API adapters, ranking, or UI filters.
3. Every review-required record should expose the missing fields and available source links.
4. Never label an unresolved opportunity as verified, eligible, or ready to apply.
5. Human review and user approval remain required before registration, document submission, payment, wallet connection, or application submission.

## Regression coverage

`tests/opportunity-triage.test.mjs` must verify that unknown KYC, citizenship, country, and payout conditions remain `review_required`, and that only explicit hard restrictions trigger `ineligible`.
