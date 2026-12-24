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

The Free plan is $0/month. Its $10 monthly credit is only for organizations created with an eligible work email; personal Gmail sign-ups start without that credit. The sandbox is free and fully mocked. At current list prices, ID verification + passive liveness + face match costs $0.30 per completed session; enabling device/IP analysis adds $0.03 (total $0.33). The $10 credit expires monthly and does not roll over. If no free credit is granted, live checks require a top-up, so do not add a payment method, top up, or switch to a paid plan without the owner's explicit approval. Keep all live checks disabled until the account's actual free credit is confirmed.

Official references:
- https://help.didit.me/documents-coverage/document-coverage-asia
- https://help.didit.me/documents-coverage/supported-documents-and-countries
- https://help.didit.me/getting-started/free-plan\n- https://help.didit.me/getting-started/create-your-account
- https://docs.didit.me/integration/sdks
- https://docs.didit.me/integration/webhooks

## Required provider setup

The following cannot be completed using GitHub or Supabase alone. The owner must create and verify a Didit Business Console organization, because Didit requires account-owner identity verification before live use.

1. Create the Didit organization at https://business.didit.me and complete its required account-owner verification.
2. Use the sandbox application first. Create a KYC workflow with ID verification, passive liveness and face-match features. Didit's current coverage table lists Passport for Iran (IRN) and Passport/Residence permit for Armenia (ARM); enable Iran + Passport in the workflow. A supported document is not automatically enabled in a workflow. Leave device/IP analysis off initially to minimize data collection and cost; it can be enabled later with approval. Do not add AML, NFC, active liveness, proof of address, custom branding or phone verification unless the owner separately approves their costs.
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
