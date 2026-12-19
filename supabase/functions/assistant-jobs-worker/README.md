# Optional five-assistant model reviews

The worker supports five separate, server-side OpenAI-compatible model calls. Model use is disabled unless the server-side feature flag is enabled and a job has explicit external-processing consent. Deterministic checks remain authoritative; model output is advisory and never counts as human approval.

## Configure a text-model provider

In the Supabase Dashboard, open the `assistant-jobs-worker` Edge Function secrets/settings and configure:

- `AI_ASSISTANTS_ENABLED=true`
- Either `AI_MODEL_FREE_TIER_CONFIRMED=true` after verifying the provider account is on a genuinely free tier, or `AI_MODEL_PAID_USAGE_APPROVED=true` only after the user explicitly approves paid usage. Without one of these flags, model calls remain disabled.
- `AI_MODEL_API_KEY` = provider API key (secret; never put it in Git, browser code, or chat)
- `AI_MODEL_NAME` = an exact model ID currently available to the provider account
- `AI_MODEL_BASE_URL` = provider's OpenAI-compatible API base URL

For Gemini, the OpenAI-compatible base URL is `https://generativelanguage.googleapis.com/v1beta/openai/`. A model ID such as `gemini-3.1-flash-lite` is only an example; verify the exact model ID, region availability, quota, pricing, and current data-use terms in the provider account before use. Do not assume that a model is free or that a free-tier quota is available. Provider configuration is not proof of a successful live connection.

Do not enable external model processing until the user has approved the data-use terms for the specific job. Each job still requires its own explicit external-processing consent. No provider request is made when consent is absent. Five role-specific reviews are five external model calls, so check the current price and quota before authorizing a job.

Official references:
- https://ai.google.dev/gemini-api/docs/pricing
- https://ai.google.dev/gemini-api/docs/available-regions
- https://aistudio.google.com/docs/rate-limits
- https://docs.github.com/en/github-models

## Capability and output boundaries

| Capability | Current worker behavior |
|---|---|
| Text, translation, research, survey, data labeling, document, coding | May create a text/Markdown draft after provider readiness, per-job consent, rights checks, and budget checks. |
| Video and audio | Text-only production plan drafts (script/storyboard or audio/voiceover plan) after the same gates. No video or audio file is rendered. The currently deployed worker must include the matching router version before the app enables this route. |
| Image | Separate native image executor; disabled by default and requires separate media-generation and budget approval, private storage, and human review. |
| Binary transcription, graphic design files, browser automation, software QA | No connected execution engine; do not present these as completed capabilities. |

A text draft is returned as Markdown with a SHA-256 integrity manifest. It is not automatically written as a DOCX/PDF, uploaded to a client project, published, or delivered externally. The user must review the content and approve any subsequent manual delivery.

## Privacy and safety

The five calls are separate and advisory-only. The request builder excludes nationality, residence, passport and personal KYC details, account identifiers, client/order identifiers, exact financial amounts, wallet addresses, transaction IDs, and payment evidence. Free-text sanitization is a defense-in-depth measure, not a guarantee that every sensitive detail can be detected; do not submit secrets or unnecessary personal data.

The model has no web-browsing tool in this integration. It cannot verify opportunity pages, platform rules, KYC, country eligibility, licensing, delivered files, or received payments. Its output must never override the rules-based eligibility, rights, quality, delivery, or payment gates. No registration, purchase, upload, message, wallet connection, payment, or client delivery is performed by these model reviews.

## Isolated Amazon Ergo evaluation (optional)

Amazon Ergo can be probed separately through Vercel AI Gateway without replacing the current text-model configuration or entering the scheduled five-assistant pipeline.

Configure these separate Supabase Edge Function secrets only after approving the test and its spending limit:

- Either `ERGO_MODEL_FREE_TIER_CONFIRMED=true` after verifying free-tier availability, or `ERGO_MODEL_PAID_USAGE_APPROVED=true` after explicit user approval. Without one of these flags, the Ergo generative probe is disabled.
- `ERGO_ASSISTANT_ENABLED=true`
- `ERGO_MODEL_API_KEY=...` (Vercel AI Gateway API key; never commit it)
- `ERGO_MODEL_NAME=amazon/ergo-1.0`
- `ERGO_MODEL_BASE_URL=https://ai-gateway.vercel.sh/v1`

The probe hard-restricts routing to the `bedrock` provider. It is available only through the worker's authenticated diagnostics request with `testErgo: true`; it sends a synthetic `Reply with exactly OK` prompt and does not process queued opportunities. It does not alter Gemini secrets, model selection, consent rules, or scheduled jobs.

The existing worker authentication secret is required for diagnostics. Never send it, the Gateway API key, or any other secret in chat. Check current model pricing and set an API-key spend cap before making a live request. A code-level or mock test is not proof of live provider connectivity.

## Optional native image executor

The worker can generate and privately store one Gemini image for an individual image task. This is disabled by default and separate from the text-review model.

Configure these server-side Edge Function secrets only after confirming current model pricing and accepting possible API charges:

- Either `AI_IMAGE_FREE_TIER_CONFIRMED=true` after verifying free-tier availability, or `AI_IMAGE_PAID_USAGE_APPROVED=true` after explicit user approval. Without one of these flags, image generation is disabled.
- `AI_IMAGE_GENERATION_ENABLED=true`
- `AI_IMAGE_MODEL_API_KEY=...` (optional; otherwise the existing `AI_MODEL_API_KEY` is reused)
- `AI_IMAGE_MODEL_NAME=gemini-3.1-flash-image` (verify current model availability before use)

The executor uses the Gemini Developer API Interactions endpoint with `store=false` and explicit inline PNG output, then validates the returned image bytes and MIME signature before storing the file in the private `client-deliverables` bucket. `store=false` prevents server-side interaction history retrieval; it does not change Google API data-use terms or project billing. It creates or reuses an owner-scoped production order and records the asset in `public.assets`. It never exposes a public URL. The job must have both the normal per-job external-processing consent and the separate one-job media-generation and budget approvals from the task form. The image is saved as a private draft only; visual quality inspection, commercial-rights review, and any client delivery still require human review and approval.

Diagnostics report whether the image executor is configured but do not generate an image. The executor is not called by scheduled opportunity discovery.

Official API reference: https://ai.google.dev/gemini-api/docs/get-started
Official image-generation guide: https://ai.google.dev/gemini-api/docs/image-generation
Official image pricing: https://ai.google.dev/gemini-api/docs/pricing
