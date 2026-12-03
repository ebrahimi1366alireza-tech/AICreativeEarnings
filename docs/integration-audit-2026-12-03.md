# Integration Audit — 2026-12-03

## Scope
Read-only checks of the connected Vercel project, Supabase project, GitHub branch, opportunity feed, assistant worker, and repository integration surfaces. No production deployment, account purchase, wallet connection, signature, or payout transaction was performed.

## Verified working
- Supabase project `hkbyijbvkymwnsgyoqmm` is reachable; core public tables exist and RLS is enabled on all 11 public tables inspected.
- `assistant-jobs-worker` Edge Function is ACTIVE (version 33). The `assistant-jobs-worker` cron job is active and scheduled every minute.
- Recent function logs show repeated worker POST responses with HTTP 200.
- A protected diagnostics request to the worker returned HTTP 200 and confirmed `AI_ASSISTANTS_ENABLED=true`, model API key/model/base URL configured, provider client ready, and provider connectivity `connected`.
- Assistant queue currently contains 38 jobs, all `review_required`, all with results, and none with a recorded error. 28 have `all_advisories_generated`; 10 are `consent_required`.
- Opportunity source registry contains 50 entries: 10 marked connected, 39 catalog-only, and 1 restricted. These are registry classifications, not proof that every connected source returned a fresh listing in this audit.
- GitHub Actions on this branch completed successfully for opportunity triage tests and full quality checks (TypeScript and production build) on commit `db702e63fdd298ab0cb69b91cf154e5d9a0f9afe`.
- Vercel environment metadata includes the public Supabase URL and publishable key for production, preview, and development. Secret values were not read or exposed.
- Supabase RLS policy performance warning on the three `assistant_consents` policies was fixed by wrapping `auth.uid()` in a scalar subquery. The policy definitions were queried again and confirmed updated.

## Blocked or not yet proven
- Real user signup/login and cross-device session persistence were not tested with a real account. Unauthenticated assistant status correctly returns 401; this does not prove authenticated account flow works.
- 39 source entries remain catalog-only. They need individual API/feed integration or explicit reason to remain catalog-only.
- The worker creates reviewable plans and model advisories; this does not prove actual image/video/audio generation, client delivery, or automated order fulfillment. The pipeline code explicitly says media production and external delivery are not connected.
- No complete live payment/payout rail was verified. No evidence of an end-to-end client payment, escrow release, or crypto withdrawal to a personal wallet was established.
- No real order-to-delivery-to-payment end-to-end test was performed.
- Supabase advisor still reports leaked-password protection disabled and `pg_net` in the public schema. These require a separate configuration/dependency review before changing.
- Nine indexes are currently reported unused. Do not remove them solely on that basis before representative production query traffic is measured.

## Changes made during this audit
- Added the active redesign branch to the GitHub quality-check workflow trigger.
- Documented `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.example`; actual values remain in Vercel environment configuration.
- Optimized the three `assistant_consents` RLS policies in the live Supabase database and verified the resulting policy expressions.

## Required next work
1. Record the live RLS policy change in a repository migration using the Supabase CLI workflow, then verify migration history and advisors.
2. Integrate and test remaining opportunity sources in small batches, preserving country/KYC/payout evidence and the no-upfront-cost filter.
3. Add a safe authenticated integration test using a dedicated test account; verify signup, login, logout, profile sync, and two-session workspace sync without touching the owner's real data.
4. Connect and test actual media-generation providers only after confirming free quota and commercial rights; keep external processing consent explicit.
5. Implement a payment ledger and verified payout integration. Keep all wallet signatures and transfers behind explicit user approval.
6. Run a supervised end-to-end test from opportunity discovery through production, review, delivery, payment evidence, and withdrawal.

## Status
The cloud assistant worker and model provider are verified operational. The application is not yet verified as an end-to-end income system. The remaining blockers above are real integration work, not cosmetic tasks.


## Country and nationality exclusion hardening

- Discovery applies the final exclusion filter to all ten feed outputs after normalization.
- Explicit country-only requirements and explicit country/nationality prohibitions are filtered, including Iranian passport/citizenship bans and Armenia-resident bans.
- The check scans title, company, location, description, payment note, and action note.
- Country names appearing as employer headquarters or ordinary context are not sufficient for exclusion.
- Regression tests cover both prohibited and non-prohibited examples.
- This is text-pattern screening only. It does not establish eligibility where the source wording is ambiguous or absent; those records remain review-required.


## Assistant pipeline hard-stop — 2026-12-03

- The five-stage assistant pipeline now stops immediately when opportunity triage returns `ineligible`.
- Creative production, quality review, delivery preparation, and earnings-ledger draft creation are marked blocked/skipped; no downstream module is invoked for a rejected opportunity.
- Regression coverage was added for a blocked residence country and rejected Iranian nationality.
- This change is committed on `redesign/navigation-foundation-v1`. GitHub Actions has not yet reported a run for the resulting commit, so the new regression test and build remain pending CI confirmation.
