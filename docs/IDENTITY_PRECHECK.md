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
- Official evidence URL and the date it was checked.

## Decision rules

- Unknown is never treated as accepted.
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

The current KYC intelligence UI stores its catalog in browser localStorage. It is not yet a shared, authenticated database and it does not perform live policy research. Evidence and statuses entered manually must be checked against current official provider terms. The UI must keep unknown records in review, never infer eligibility from a platform name or country alone.
