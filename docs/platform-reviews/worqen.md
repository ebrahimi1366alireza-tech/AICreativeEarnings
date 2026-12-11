# Worqen platform review

Checked: 2026-12-11
Category: cross-border freelance marketplace with on-chain escrow
Decision: `review_required` — promising payout structure, but mandatory identity/sanctions verification and address evidence remain unresolved for this user. No account was created and no application was submitted.

## Country and identity

Official Worqen pages state that the service is available in most countries but unavailable to visitors connecting from Cuba, Iran, North Korea, Syria, Russia, Belarus, Venezuela, Myanmar and Afghanistan. Armenia is not named in that published list. This is a location-based statement; it is not proof that every Iranian passport holder is accepted.

The official Identity Verification Policy says verification is required before applying to a job, sending/accepting invitations, funding escrow, or receiving payment. Verification is performed by Persona and includes:
- Government-issued identity document (passport, national ID or driver's licence).
- Live selfie and liveness check with biometric face matching.
- Full legal name, date of birth, nationality, document number and expiry.
- Proof of address (utility bill or bank statement from the last 3 months) where required.
- Screening against OFAC, EU, UK and UN sanctions lists.

The policy says users in comprehensive-sanctions territories, currently including Iran, are refused. It does not explicitly say that an Iranian-issued passport is rejected when the person is physically in Armenia. The user's Armenian visitor stay, lack of an official Armenian residence permit, and lack of an Armenian bank account do not establish that any requested proof-of-address requirement can be met. Keep Iranian-passport acceptance and address verification as unknown; do not infer eligibility from the Armenia region landing page.

The platform requires the settlement wallet to belong to the same verified person. Do not use a third-party wallet or attempt to bypass screening.

## Fees, escrow and payout

- Basic account: free.
- Worker platform fee: 0%; the client pays a 5% fee on top of the agreed job amount.
- Payment assets listed by Worqen: USDC, USDT, EURC or SOL on Solana.
- Escrow: the employer funds the on-chain escrow before work starts; the worker is paid after milestone approval or under the stated hourly review clock.
- Solana network fees are separate.
- External self-custody Solana wallets are supported. A platform-managed wallet is also offered, but its private keys are stored encrypted on Worqen's servers; prefer a wallet controlled directly by the user if proceeding.
- The escrow program is open source, but the platform says it has not undergone an independent third-party audit. Treat this as a counterparty/technical risk, not as proof of a defect.

This is not a deposit-to-apply model according to the published pricing and workflow. Never begin work until the exact contract's escrow is visibly funded and the deliverable/milestones are agreed in writing.

## Live work check

The official jobs page displayed 31 listings at the time checked. Many visible entries were service offers posted by other freelancers rather than genuine client job openings. The clearly visible buyer-side posts were mostly technical/security work outside the user's confirmed skill set. No suitable, currently open client job for Persian/Afghan cuisine, menu/recipe development, or the AI-creative deliverables in this project was confirmed in this pass.

A marketplace existing and displaying listings is not evidence of an available, funded job for this user.

## Decision and next gate

Keep Worqen in the app/catalog as `review_required`, not `eligible` or `ready`.

Before any registration/application:
1. Obtain written clarification from Worqen support on whether an Iranian passport holder physically in Armenia on visitor status can pass its Persona and sanctions checks.
2. Clarify what proof of address will be required for this specific account and whether an Armenian visitor can satisfy it without a residence permit or local bank account.
3. Confirm that the user can select a self-custody Solana wallet they personally control and receive USDC/USDT.
4. Recheck for a genuine client job that matches the user's work and confirm its escrow is funded before any production starts.

No identity document, selfie, biometric consent, account registration, wallet connection, legal acceptance, bid, payment or transaction was performed.

## Official sources

- Homepage and country availability: https://worqen.com/
- About, fee and wallet model: https://worqen.com/about
- How escrow and payouts work: https://worqen.com/how-it-works
- Identity Verification Policy: https://worqen.com/legal/identity-verification
- Privacy Policy: https://worqen.com/legal/privacy
- Live jobs board: https://worqen.com/jobs
