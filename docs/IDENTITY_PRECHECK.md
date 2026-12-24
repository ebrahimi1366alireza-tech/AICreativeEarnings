# Identity and payout pre-registration check

This preflight is a conservative eligibility screen. It is not a KYC provider and does not verify a person's identity.

## Separate dimensions

Before a registration flow is allowed to proceed, review each platform against:
- Citizenship and the exact identity document accepted for that citizenship.
- Residence-country access, separately from citizenship.
- Payout or bank-account country support, separately from both citizenship and residence.
- Whether email verification, phone verification, proof of address, and date-of-birth checks are required.
- KYC type (none, identity document, address/tax document, selfie/liveness, or unknown).
- Payout route, asset/network, minimum withdrawal, fees, and mandatory deposits or subscriptions.
- Official evidence links for citizenship/document acceptance, residence access, KYC steps, payout route, fees, and address documents when applicable; record the check date.

## Decision rules

- Unknown is never treated as accepted.
- One general platform link is not sufficient evidence for every dimension. Readiness requires separate official HTTPS evidence for residence, KYC, payout, and fees, plus citizenship or address evidence when the selected KYC requires it.
- A platform requiring an identity document cannot be marked ready until acceptance for the selected citizenship is explicitly documented.
- A platform cannot be marked ready until residence-country access and payout-country support are both explicitly allowed.
- Email, phone, address, and date-of-birth requirements must each be explicitly recorded as required or not required.
- A required phone, email, or face/liveness check is completed by the account owner through the official provider. The assistant may pause and create a handoff, but must not impersonate the user.
- Required proof of address must be reviewed against the user's real, currently available documents, and acceptance is recorded separately for each residence country. A residence permit is not assumed to be the only acceptable document. Do not infer residency status or fabricate evidence.
- Mandatory signup fees, deposits, or subscriptions make the platform ineligible under the project's no-upfront-cost rule.
- Direct crypto payout requires a documented asset and network. Fiat-only or internal-wallet payout does not satisfy a direct-crypto-only preference unless the owner explicitly changes that policy.

## Human action and data handling

- The account owner performs OTP, CAPTCHA, face/liveness, passkey, and legal-consent steps.
- Passport or other identity documents may only be uploaded by the account owner, on the official provider page, after explicit consent.
- Do not store passport scans, biometrics, passwords, OTPs, recovery codes, API tokens, or wallet secrets in the app's handoff queue, local logs, or assistant checkpoints.
- A user clicking "complete" is not trusted verification. A provider callback or trusted server-side evidence is required before an identity-dependent task can resume.

## Persistence and limits

The KYC catalog syncs to owner-scoped Supabase tables when the user is signed in, protected by row-level security; browser localStorage remains a fallback. The catalog does not store identity documents, biometrics, passwords, OTPs, or wallet secrets, and it does not perform automatic live policy research. Evidence and statuses must be checked against current official provider terms. A regional listings page is not proof that a passport, residence, bank country, KYC flow, or payout route is accepted. Unknown records remain in review; never infer eligibility from a platform name or country alone.
