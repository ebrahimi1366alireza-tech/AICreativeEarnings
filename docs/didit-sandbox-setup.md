# Didit KYC Sandbox integration

This repository implements a **sandbox-only** hosted verification flow. It does not establish that an Iranian passport will be accepted by a downstream marketplace, and a sandbox decision is not production KYC.

## Required Vercel environment variables

Set these server-side only (never NEXT_PUBLIC):
- `DIDIT_ENVIRONMENT=sandbox`
- `DIDIT_API_KEY=sk_test_...`
- `DIDIT_WORKFLOW_ID=<published workflow UUID>`
Set `DIDIT_WEBHOOK_SECRET` and `DIDIT_WORKFLOW_ID` as Supabase Edge Function secrets. Supabase injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into Edge Functions automatically; do not copy the service-role key to Vercel.

Do not set a live key or change the environment to live. No live verification or paid check is enabled by this integration.

## Didit console setup

1. Create/select a Didit Sandbox application and publish a KYC workflow.
2. Copy the Sandbox API key and the workflow's stable `workflow_id` (not `settings_uuid`).
3. Add a webhook destination:
   - URL: `https://hkbyijbvkymwnsgyoqmm.supabase.co/functions/v1/didit-webhook`
   - Events: `status.updated`
   - Version: `v3`
4. Save the destination's `secret_shared_key` as `DIDIT_WEBHOOK_SECRET`.
5. Add `DIDIT_ENVIRONMENT=sandbox`, `DIDIT_API_KEY` and `DIDIT_WORKFLOW_ID` to Vercel and redeploy. Do not add a Supabase service-role key to Vercel.

## Supabase Edge Function setup

Deploy `supabase/functions/didit-webhook/index.ts` as `didit-webhook` with JWT verification disabled. The function authenticates every request with Didit HMAC signatures. Set `DIDIT_WEBHOOK_SECRET` and `DIDIT_WORKFLOW_ID` in Supabase Project Settings → Edge Functions → Secrets. The webhook URL configured in Didit is the Supabase function URL above.

## Database setup

Apply migrations `202612240001_didit_sandbox_session_columns.sql` and `202612240002_didit_sandbox_webhook.sql` in order. The first adds server-owned provider metadata and an authenticated owner-scoped RPC for creating a handoff. The second creates an event de-duplication table and a SECURITY DEFINER RPC that atomically updates the handoff only when the session, owner, workflow and sandbox environment match. The webhook RPC is executable only by `service_role`. to the Supabase project. It creates an event de-duplication table and a SECURITY DEFINER RPC that atomically updates the handoff only when the session, owner and sandbox environment match. The RPC is executable only by `service_role`.

## Verification and safety

- The user opens the hosted Didit URL and completes any requested document/face steps directly with Didit.
- The app does not collect passport images, face templates, OTPs or account passwords.
- A browser redirect is not proof of verification. Only a fresh `X-Signature-V2` signed `status.updated` webhook can mark a handoff verified.
- Duplicate `event_id` deliveries are idempotent; timestamps older/newer than 5 minutes are rejected.
- Live environment and non-test API keys are rejected by the session creation route.
- Sandbox outcomes are test fixtures, not evidence that the user's identity is accepted by any earning platform.

## What remains user-controlled

A Didit Business Console account, Sandbox API key, published workflow and webhook destination signing secret must be created by the account owner. The app owner must add the Sandbox API key and environment values in Vercel, add webhook secrets in Supabase, and apply the SQL migrations. The Edge Function must be deployed before adding the Didit webhook destination. Never send these secrets in chat.
