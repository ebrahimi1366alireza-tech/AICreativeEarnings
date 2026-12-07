# Crypto and creator platform review — 2026-12-07

Scope: official public terms, help pages and listing pages only. This is a research record, not a legal opinion or proof that an account can onboard. User context for screening: Iranian passport, currently in Armenia without an Armenian residence permit, prefers no mandatory upfront payment and a payout to a personally controlled crypto wallet. Keep nationality, residence, IP, passport acceptance, KYC and payout eligibility separate.

## Summary

| Platform | Current classification | No-upfront-cost fit | Crypto payout evidence | User-specific eligibility |
|---|---|---|---|---|
| LaborX | Freelance marketplace | No mandatory worker deposit identified in the cited terms; contract escrow is normally client-funded. Per-contract costs still need checking. | Platform describes crypto payments and escrow; exact assets, withdrawal fees and account payout route need live confirmation. | Terms prohibit use by persons barred under applicable laws, including laws of country of residence or use. No explicit blanket Iranian-passport rule found in the reviewed terms. Review required, not eligible. |
| Superteam Earn | Bounties, grants and freelance projects | Variable. Terms permit fees and network gas; escrow is optional and partner-controlled. Only no-cost listings qualify. | Terms permit fiat or crypto by private agreement with each Partner; escrow may be used. No universal wallet payout guarantee. | A regional landing page markets remote opportunities to talent in Iran, but individual listings can exclude Iran or other sanctioned jurisdictions. Listing-specific review required. |
| Taskmarket | Onchain bounty/task marketplace | Search and work submission are free; some actions cost 0.001 USDC/OUSD. Claim-mode tasks may require a requester-configured worker deposit. Exclude any task requiring one. | Official docs describe USDC on Base and OUSD on Tempo, with automated onchain escrow/payout. Verify exact task network and actual net reward. | No authoritative blanket Iran/Armenia rule confirmed in this review. Keep country, identity and sanctions eligibility unknown pending current official confirmation. |
| Subnano | Creator self-publishing / pay-per-post marketplace | Free publishing; no monthly plan or minimum payout. This is not paid work or guaranteed demand. | Creator can receive Nano or native USDC on Base to own wallet; 7.5% fee on Nano sales, 15% fee on USDC sales; payout is forwarded per verified sale. | Current terms do not establish explicit acceptance of Iranian citizens or Armenia-based creators. Review required; do not infer global availability from marketing copy. |

## 1. LaborX

Official terms: https://laborx.com/static/docs/terms-of-use.pdf

- Registration may request email, username, telephone number and password.
- Clause 3.5 says users cannot use the service if barred under Australian law or other applicable laws, including laws of the country where they reside or from which they use the service.
- The terms reviewed do not publish a blanket list of prohibited nationalities and do not explicitly state that Iranian passports are rejected.
- Clause 4.1(h) prohibits automated use of the website/services. Discovery may be read-only, but do not automate account use, bids, applications, or user actions.
- LaborX's own guide describes crypto-based contracts, employer-funded escrow and a 10% freelancer fee. Treat that as general platform information; verify current fee and token/network on the actual contract before accepting.
- Do not confuse LaborX with LAB (lab.pro). LAB's separate terms explicitly prohibit Iranian citizens/residents and are not LaborX terms.

Decision: keep LaborX as a candidate source; review_required until the user can confirm onboarding, phone acceptance, identity/KYC stages, exact withdrawal route, asset/network, minimum and fees from official in-account evidence.

## 2. Superteam Earn

Official terms (effective 2026-06-24): https://superteam.fun/earn/terms-of-use.pdf

- Clauses 3.4–3.5 require users not to be subject to relevant economic sanctions and prohibit use where the service would be illegal for a user based on location, citizenship or residence.
- The official regional page https://superteam.fun/earn/regions/iran advertises remote Web3 gigs for talent in Iran. This is evidence that an Iran-focused landing page exists, not a blanket guarantee for every campaign, sponsor, KYC flow or payment.
- Some individual listings include narrower geographical restrictions. Example: https://superteam.fun/earn/listing/multichain-track excludes OFAC-sanctioned countries including Iran. Apply each listing's own scope.
- Clauses 5–7: fees may be charged; a smart-contract escrow may be offered to a Partner to show proof of funds; partner/provider payments may be fiat or crypto by private agreement; release depends on Partner authorization; third-party gas/transaction fees may apply.
- Clause 2.3 and clause 14.2 state that Superteam Earn is an intermediary/platform provider and disclaims liability for non-payment disputes between Partner and Service Provider.

Decision: conditional candidate, not a universal eligible platform. Prioritize only listings with no worker deposit, clear deliverables, explicit location scope, documented sponsor funding/escrow, agreed USDC asset/network and a verified wallet payout route. Do not assume every reward is USDC or escrow-funded.

## 3. Taskmarket

Official docs:
- Fees and payments: https://docs.taskmarket.dev/concepts/fees-payments
- Network fees: https://docs.taskmarket.dev/networks/fees
- API reference: https://docs.taskmarket.dev/api/reference

- Searching/viewing tasks and submitting work are documented as free.
- Registration via the init flow is documented as free; manual identity registration is listed at 0.001.
- Standard paid actions are generally 0.001 USDC on Base or 0.001 OUSD on Tempo. The first five bounty/benchmark submissions per worker may be free under the documented threshold; later submissions can cost 0.001.
- Claiming a task is free unless the requester configured a worker deposit. A configured deposit is disqualifying under this user's rules.
- The current docs state 0% platform fee on rewards on Base and Tempo, but tasks created under an earlier fee schedule retain their original fee. Read platformFeeBps and netReward for each task.
- The platform docs describe payment-token escrow and automated payout. This is stronger than a simple reward counter, but does not prove that every listing is suitable or geographically available.
- Prefer Base USDC listings. Do not treat Tempo OUSD as equivalent to USDC or assume an exchange route. The user's preferred route is direct to a personal wallet.

Decision: promising task-market candidate if the actual task is open, creative/legitimate, Base USDC, no configured worker deposit, no paid pitch/auction action, and the net reward and location/KYC requirements are clear. Keep uncertain nationality/residence/KYC as review_required.

## 4. Subnano

Official terms: https://subnano.ai/terms
Official creator page: https://subnano.ai/creators
Official FAQ: https://subnano.ai/faq

- Subnano is a digital-content marketplace: creators publish posts/files for sale or tips. It is not a client-job board and does not guarantee buyers or income.
- Creators can set a Nano address and/or Base address for native USDC payouts.
- Current terms/FAQ state 7.5% commission on Nano creator sales and 15% on USDC creator sales; the creator share is forwarded after a verified sale. There is no general-purpose balance or minimum payout threshold.
- Publishing is described as free and there is no monthly plan. Network/provider issues can delay forwarding. For USDC, the supported rail is Base; verify the exact wallet and chain before use.
- Creators must provide accurate seller/contact information and comply with applicable law/tax obligations. The reviewed terms do not establish an explicit Iranian-nationality or Armenia-residence acceptance rule.
- Do not upload client work, copyrighted material, personal information or third-party assets without appropriate rights. Content is indexed for discovery under the platform's terms.

Decision: optional low-cost creator channel, not a primary guaranteed-income opportunity. If used, publish original Persian/English creative assets, templates or tutorials only after reviewing rights and seller requirements. No paid promotion or contribution is necessary to publish.

## Implementation notes

- Keep these four platforms distinct in the catalogue. Do not merge LAB with LaborX.
- Keep the discovery feeds read-only. No signup, KYC upload, bids, wallet connection/signature, claim, publishing, or payment without explicit user approval.
- Record country eligibility as unknown unless the source explicitly states the relevant nationality/residence/IP scope.
- For each listing, store its exact official source URL, posted/open status, sponsor/partner, task-specific location restriction, payout asset/network, net reward, worker deposit, paid action cost, KYC stage, minimum and independent payout evidence.
- Never promote a platform or listing to eligible based only on a landing page, a wallet option, or a displayed reward.