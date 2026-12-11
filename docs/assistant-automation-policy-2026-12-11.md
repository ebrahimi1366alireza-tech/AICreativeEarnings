# Assistant automation and approval policy (2026-12-11)

## Meaning of `review_required`

The database status `assistant_jobs.status = review_required` is a conservative workflow outcome. It does **not** mean the owner must manually approve every queued row, and it does not mean the worker failed. It means the deterministic pipeline ran and stored its result, but the opportunity has not been proven eligible for external execution or payment.

Internal preparation can still run without owner approval when there is no confirmed prohibition or mandatory upfront cost: deduplication, evidence-gap detection, eligibility classification, production/task drafts, QC checklists, delivery drafts, and pending-ledger previews.

## What must remain behind explicit owner approval

- Creating accounts or submitting personal identity/KYC documents.
- Connecting/signing with a wallet, accepting contracts or terms, or placing bids/applications.
- Public posting, contacting clients, submitting survey answers or performing platform actions as the user.
- Uploading or delivering final assets to a client.
- Purchases, deposits, unlock fees, subscriptions, or fund transfers.

## Automatic hard stops

Confirmed ineligibility, an explicit Iranian passport/nationality restriction, an Armenia residence/IP restriction that applies to the user's actual situation, or a mandatory deposit/subscription/purchase/withdrawal-unlock fee blocks the opportunity. Unknown country, nationality, KYC, phone, payout, minimum, fee, or source evidence remains visible as a risk; it is not silently treated as eligible or rejected.

## Evidence limitation

An HTTPS URL proves only that a URL was supplied. It does not prove the page is official, current, relevant, or says what the payload claims. The current triage engine does not fetch and independently verify source-page contents. Therefore no current opportunity can be auto-approved as eligible solely from URL presence. The automation policy keeps these opportunities in `review_required` while allowing safe internal preparation.

## Existing queue

Previously completed rows predate the policy and do not contain its `automationPolicy` result. Do not bulk requeue or rewrite those rows merely to attach the new field: reprocessing may repeat model calls and consume provider quota. Recompute only through a reviewed, bounded backfill after its cost, consent, and idempotency behavior are tested.

## Release boundary

This policy is implemented in the Supabase worker branch and covered by unit and pipeline tests. It is not active in production until the PR is reviewed, merged, and the Edge Function is deployed. No queue rows, account registrations, external submissions, payments, uploads, or production deployment are performed by this change.
