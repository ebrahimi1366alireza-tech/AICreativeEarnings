# Didit KYC integration

## What is implemented

- Authenticated server route creates a Didit V3 verification session only after explicit biometric/document consent.
- Sandbox is the default. Live mode requires a separate explicit environment setting and separate live credentials.
- The hosted verification URL is allowlisted to `https://verify.didit.me`.
- The app stores only the Didit session ID, a random vendor reference, environment and status in `human_verification_handoffs`.
- The Supabase Edge Function `didit-kyc-webhook` verifies the full-payload `X-Signature-V2` HMAC, rejects timestamps older than five minutes, deduplicates event IDs and updates provider status.
- A session becomes `verified` only if Didit reports Approved and the decision includes approved ID verification, liveness and face-match results. A user cannot mark a Didit session verified manually.
- Passport images, selfies, biometric payloads and full webhook bodies are not stored by this app.

## Provider coverage and cost

Didit's current coverage list includes Iranian passports (IRN) and Armenian passports/residence documents. A supported document is not automatically enabled in a particular workflow: the workflow's ID Verification step must include the country and passport subtype. Coverage does not guarantee the provider's business-account approval or a successful individual decision.

The current Free plan provides $10 monthly credit to eligible work-email sign-ups; the full ID workflow is listed at $0.33 per completed check. The sandbox is free for testing. The free credit does not roll over, and usage beyond it can consume a top-up balance. Do not add a payment method, top up, or switch to a paid plan without the owner's explicit approval. A Gmail address may not qualify as a work email, so do not assume the $10 credit will be granted.

Official references:
- https://help.didit.me/documents-coverage/document-coverage-asia
- https://help.didit.me/documents-coverage/supported-documents-and-countries
- https://help.didit.me/getting-started/free-plan
- https://docs.didit.me/integration/sdks
- https://docs.didit.me/integration/webhooks

## Required provider setup

The following cannot be completed using GitHub or Supabase alone. The owner must create and verify a Didit Business Console organization, because Didit requires account-owner identity verification before live use.

1. Create the Didit organization at https://business.didit.me and complete its required account-owner verification.
2. Use the sandbox application first. Create a KYC workflow with ID/OCR, passive liveness and face-match features. Ensure Iran (IRN) is enabled with the Passport subtype. Armenia may remain enabled as an additional document/residence context. Do not add AML or phone verification unless the owner separately approves those checks and their costs.
3. Create a V3 webhook destination:
   - URL: `https://hkbyijbvkymwnsgyoqmm.supabase.co/functions/v1/didit-kyc-webhook`
   - Events: `status.updated`, `data.updated`
   - Webhook version: `v3`
4. Save the destination's `secret_shared_key` as the Supabase Edge Function secret `DIDIT_WEBHOOK_SECRET`. Never put it in source control or the client.
5. Add the sandbox API key and workflow ID as Vercel Production environment variables:
   - `DIDIT_ENVIRONMENT=sandbox`
   - `DIDIT_SANDBOX_API_KEY`
   - `DIDIT_SANDBOX_WORKFLOW_ID`
6. Deploy/restart the app after environment variables are added. Use Didit's "Send test event" for approved, declined and in-review webhook scenarios. Verify the app only marks Approved when all three required feature arrays are approved.
7. Only after sandbox testing and explicit owner approval may the live API key/workflow ID be configured and `DIDIT_ENVIRONMENT` changed to `live`. Live checks can consume credit or money.

## Current activation blockers

- Didit Business Console organization and account-owner verification are not yet completed by the owner.
- No Didit sandbox API key or workflow ID is configured in Vercel.
- No Didit webhook signing secret is configured in Supabase.
- A real live verification has not been run.
- The privacy notice still requires the legal operator name, official privacy contact, and final app-side retention/deletion policy before live use.

Therefore this change prepares and deploys the technical integration, but it does not claim that real KYC is active or that any person has been verified.
