# RollerCoin platform review

Checked: 2026-12-07
Category: browser game / crypto reward game
Decision: `review_required` for this user's account until current IP access, in-account withdrawal options, and identity-document acceptance are confirmed.

## Geography and identity: keep scopes separate

- The official Terms list Iran among comprehensively sanctioned countries and say RollerCoin does not provide services to, or accept gamers from, the listed countries. This is a **country-of-use/service restriction**. The text does not explicitly say that an Iranian passport is rejected when the player is using the service from another country.
- The official access FAQ says a country on the sanctions list can prevent access. The Terms separately reserve the right to block certain IP addresses.
- The Terms also reserve the right to request identity documents, but the reviewed public text does not provide a list of accepted passport-issuing countries or explicitly reject Iranian passports.
- Therefore: do not label the Iranian passport as rejected. Keep passport acceptance unknown. The Iran country-of-use restriction is distinct; the user's current IP country must be confirmed independently. The user reports living in Armenia and previously encountering an IP access block; do not advise bypassing a geographic restriction.

Official sources:
- Terms: https://rollercoin.com/terms
- Access FAQ: https://faq.rollercoin.com/rollercoin/f.a.q./profile/11.-why-cant-i-access-rollercoin

## Wallet and withdrawals

- Official withdrawal instructions say to open Wallet, choose a coin with a Withdraw option, enter an external wallet address and amount, then confirm using an email code.
- RollerCoin warns that some assets may be mineable/depositable but not withdrawable. The presence of an internal balance does not prove that a particular asset can be withdrawn.
- Official deposit FAQ says RollerCoin does not charge its own deposit/withdrawal fee; blockchain network fees still apply. Terms say transaction costs are paid by the user.
- Official FAQ says withdrawal cannot be submitted below the minimum, and coins without an active Withdraw option are unavailable for withdrawal.
The current official RollerCoin blog publishes a Bitcoin withdrawal minimum of **0.00085 BTC on the Bitcoin network**. Other assets and networks have different thresholds or may not have Withdraw enabled. Confirm the current threshold in the user's in-account Wallet/Withdraw screen before acting; do not copy third-party tables into a current eligibility decision.
- Official sources conflict on processing time: the Terms say 1–5 business days, an older FAQ says up to 10 business days, and the newer official blog says Bitcoin withdrawals typically take up to 24 hours and some may take 72 hours. Treat timing as variable and do not promise a payout date.

Official sources:
- Withdraw steps: https://faq.rollercoin.com/rollercoin/f.a.q./wallet/8.-how-to-make-a-withdrawal
- Minimum/unavailable withdrawal FAQ: https://faq.rollercoin.com/rollercoin/f.a.q./wallet/14.-why-cant-i-make-a-withdrawal
- Fee/network FAQ: https://faq.rollercoin.com/rollercoin/f.a.q./wallet/1.-how-to-make-a-deposit
- Processing FAQ: https://faq.rollercoin.com/rollercoin/f.a.q./wallet/10.-how-much-time-does-it-take-for-withdrawal-to-be-processed
- Newer official withdrawal article: https://rollercoin.com/blog/is-rollercoin-legit

## Independent user payout reports

Positive reports found:
- Reddit thread from February 2023 contains multiple users claiming successful BTC, ETH, BNB, MATIC and DOGE withdrawals. These are old, self-reported comments, not independently verified transaction records: https://www.reddit.com/r/rollercoin/comments/10ye915
- A YouTube creator published a walkthrough on 2026-10-31 claiming 29 payouts and 5,617 DOGE since May 2023, and says the video shows payout history and blockchain checking. The description includes a referral link and does not itself provide a transaction ID in the searchable description: https://www.youtube.com/watch?v=dTx6wq2eX1I
- A third-party payout tracker reports a $51.41 RollerCoin payout on 2026-11-29, but explicitly says the transaction ID/receipt is pending: https://gravytrainglobal.com/platforms/rollercoin

Negative or cautionary reports:
- Trustpilot currently displays a warning that its rating is unavailable because the company breached its guidelines, and says a number of fake reviews were removed. Recent reviews include complaints about account bans and spending with low/uncertain returns; company replies acknowledge that accounts may be suspended and that withdrawals can take up to 10 business days: https://www.trustpilot.com/review/rollercoin.com
- The same Trustpilot page includes both positive and negative experiences; reviews are user reports, not verified payout evidence.

Evidence conclusion:
- There are multiple user-reported successful withdrawals, including a recent creator claim.
- No transaction ID from those claims was independently checked in this review.
- Record payout proof as `community_reports_found`, not `onchain_transaction_verified`.
- Keep RollerCoin at `review_required` until a real transaction ID is checked in the relevant block explorer and the user's own Wallet shows a currently enabled withdrawal route, its exact minimum, asset/network and fees.

## Costs and safe use

- The official Terms permit in-game purchases but do not state that a purchase is required merely to play. Keep only free gameplay and free daily/browser tasks in this user's shortlist.
- Exclude buying miners, paid passes, deposits, paid boosts, paid offers, and any payment to unlock a withdrawal.
- RollerCoin's Terms prohibit bots and automated scripts unless explicitly authorized. The project must not automate gameplay, simulate human activity, or bypass access controls/CAPTCHAs.

## User-specific notes

- The user previously created an account using email; do not ask them to register again.
- The user reported an IP access restriction. Treat that as an account/access issue, not proof of an Iranian-passport ban.
- Do not ask for passwords, OTPs, seed phrases, private keys, or wallet signatures.

## Application review-queue record — 2026-12-10

RollerCoin is included in the app's opportunity review queue as `review_required`, with explicit unresolved checks for Armenia IP access, Iranian passport acceptance, account-level Withdraw availability, asset/network minimums and fees, and independently verified payout evidence. This is a research record only: it does not claim account eligibility, does not start gameplay, and does not authorize purchases, wallet connection, or account actions. The app seeds this review record once per local workspace and avoids duplicating an existing RollerCoin entry.
