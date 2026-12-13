# Optional five-assistant model reviews

The worker supports five separate, server-side OpenAI-compatible model calls. The model is **disabled by default**. The existing deterministic checks remain authoritative even after model activation.

## Configure a provider

Current provider research (2026-12-01): Google lists `gemini-3.5-flash-lite` as free of charge on its Free tier, and Armenia is on the supported-region list. This does **not** guarantee a particular project's quota or availability; check the active project limits in AI Studio before enabling. Google also states that Free-tier inputs/outputs may be used to improve its products, unlike the Paid tier. Keep the model disabled unless the user has explicitly accepted that data-use policy for the specific job. GitHub Models was retired on July 30, 2026 and must not be treated as a fallback.

Official references:
- https://ai.google.dev/gemini-api/docs/pricing
- https://ai.google.dev/gemini-api/docs/available-regions
- https://aistudio.google.com/docs/rate-limits
- https://docs.github.com/en/github-models

In the Supabase Dashboard, open the project's Edge Function secrets/settings for `assistant-jobs-worker` and add:

- `AI_ASSISTANTS_ENABLED` = `true`
- `AI_MODEL_API_KEY` = the provider API key (secret; never put it in Git, browser code, or chat)
- `AI_MODEL_NAME` = `gemini-3.5-flash-lite` (or another exact model ID currently enabled for the provider account)
- `AI_MODEL_BASE_URL` = `https://generativelanguage.googleapis.com/v1beta/openai/` for Google's Gemini OpenAI-compatible endpoint

Redeploy the Edge Function after changing secrets if the dashboard does not apply them automatically. Do not enable the model until the provider account, current free quota, region availability, and data-use terms have been checked. A free tier may have rate limits and may change.

## Privacy and safety

The five calls are separate and advisory-only. The following are deliberately excluded from model requests: nationality, residence, passport and personal KYC details, account identifiers, client/order identifiers, exact financial amounts, wallet addresses, transaction IDs and payment evidence.

The model has no web-browsing tool in this integration. It cannot verify opportunity pages, platform rules, KYC, country eligibility, licensing, delivered files, or received payments. Its output must never override the rules-based eligibility, rights, quality, delivery, or payment gates. No registration, purchase, upload, message, wallet connection, or client delivery is performed.


## Isolated Amazon Ergo evaluation (optional)

Amazon Ergo can be probed separately through Vercel AI Gateway without replacing the current Gemini configuration or entering the scheduled five-assistant pipeline.

Configure these **separate Supabase Edge Function secrets** only after approving the test and its spending limit:

- `ERGO_ASSISTANT_ENABLED=true`
- `ERGO_MODEL_API_KEY=...` (a Vercel AI Gateway API key; never commit it)
- `ERGO_MODEL_NAME=amazon/ergo-1.0`
- `ERGO_MODEL_BASE_URL=https://ai-gateway.vercel.sh/v1`

The probe hard-restricts routing to the `bedrock` provider. This is intentional: the current AI Gateway catalog lists other Ergo providers that do not advertise zero-data-retention, while Bedrock does. The probe is available only through the worker's authenticated diagnostics request with `testErgo: true`; it sends a synthetic `Reply with exactly OK` prompt and does not process queued opportunities. It does not alter Gemini secrets, model selection, consent rules, or scheduled jobs.

The existing worker authentication secret is still required for diagnostics. Never send it, the Gateway API key, or any other secret in chat. Check Vercel AI Gateway's current model pricing and set an API-key spend cap before making the live request. A code-level or mock test is not proof of live provider connectivity.


## Optional native image executor

The worker can generate and privately store one Gemini image for an individual image task. This is disabled by default and is separate from the text-review model.

Configure these server-side Edge Function secrets only after confirming the current model price and accepting possible API charges:

- `AI_IMAGE_GENERATION_ENABLED=true`
- `AI_IMAGE_MODEL_API_KEY=...` (optional; otherwise the existing `AI_MODEL_API_KEY` is reused)
- `AI_IMAGE_MODEL_NAME=gemini-3.1-flash-image`

The executor uses the Gemini Developer API Interactions endpoint with `store=false` and explicit inline PNG output, then validates the returned image bytes and MIME signature before storing the file in the private `client-deliverables` bucket. `store=false` prevents server-side interaction history retrieval; it does not change Google API data-use terms or project billing. It creates or reuses an owner-scoped production order and records the asset in `public.assets`. It never exposes a public URL. The job must have both the normal per-job external-processing consent and the separate one-job media-generation/budget approval from the task form. The image is saved as a private draft only; visual quality inspection, commercial-rights review, and any client delivery still require human review/approval.

Diagnostics report whether the image executor is configured but do not generate an image. The executor is not called by scheduled opportunity discovery. Video, audio, transcription of binary media, and browser automation remain unconnected executor types.

Official API reference: https://ai.google.dev/gemini-api/docs/get-started
Official image-generation guide: https://ai.google.dev/gemini-api/docs/image-generation
Official image pricing: https://ai.google.dev/gemini-api/docs/pricing
