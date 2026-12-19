# Assistant worker operations and consent — 2026-11-29

## Consent boundaries

- The five persistent assistant switches authorize the five in-app assistant modules for the signed-in user. They do not, by themselves, authorize sending a brief to an external model.
- An external model request requires BOTH conditions:
  1. All five saved assistant permissions are granted for that user.
  2. The user explicitly checks the separate external-processing consent for that specific job.
- A missing per-job consent flag is treated as denial, not as implicit consent. A per-job denial always blocks external processing even when all five persistent switches are granted.
- The per-job consent UI warns that a provider request may consume API credits or budget. Do not enable external inference without the user's explicit acceptance of the possible cost.
- Only allowlisted, non-sensitive fields are eligible for model transmission. Nationality, residence, passport, personal KYC details, account identifiers, exact financial amounts, wallet addresses, transaction IDs, and payment evidence are excluded.

## Five assistant stages

1. Opportunity Triage — evidence gaps and human verification checklist only.
2. Creative Producer — production plan and prompt; does not create a media file.
3. Quality Reviewer — reviews the plan, not an actual media file.
4. Delivery Assistant — prepares a checklist and draft; does not upload or send.
5. Earnings Auditor — bookkeeping checklist; does not verify receipt of funds.

All model outputs are advisory. They cannot override deterministic eligibility, rights, quality, delivery, or payment gates. Every completed run remains in human review; review_required is not approval or delivery completion.

## Automatic discovery and external model consent

- Automatically discovered opportunity jobs are queued with `allowExternalProcessing=false`. They still run the five deterministic in-app stages, but no task details are sent to Gemini or another external model.
- All five saved assistant switches are not a substitute for consent to external processing on each individual job. A user must explicitly approve external processing for that specific job before the worker may make model calls.
- Existing queued discovery jobs were also changed to `allowExternalProcessing=false` so that previously generated queue payloads cannot accidentally imply consent.

## Worker and provider operation

- The scheduled `assistant-jobs-worker` cron runs every 15 minutes, 24 hours a day (`*/15 * * * *`, UTC). This includes both 00:00 and 12:00 Armenia time; it is not limited to daytime hours. Each invocation claims at most one queued job. With an empty queue it performs no model inference.

- The Supabase Edge Function assistant-jobs-worker is protected by its own worker-secret check. JWT gateway verification remains disabled because the function performs this separate authentication itself.
- The scheduled worker claims at most one job per invocation. Empty-queue health checks should return zero claimed jobs without contacting the model provider.
- A diagnostics request with testProvider:false checks only configuration and makes no provider request. A primary-provider probe with testProvider:true performs one read-only model-catalog GET to validate authentication and model availability; it does not submit a prompt or consume generation tokens. It cannot guarantee quota or free generation. The separate testErgo:true probe sends a synthetic prompt and may consume provider usage.
- Text-model calls fail closed unless either `AI_MODEL_FREE_TIER_CONFIRMED=true` has been set after verifying the provider account and current free quota, or `AI_MODEL_PAID_USAGE_APPROVED=true` has been set after explicit user approval. The same gate applies to the Next.js advice endpoint and live quality-check script.
- Image generation has its own `AI_IMAGE_FREE_TIER_CONFIRMED` / `AI_IMAGE_PAID_USAGE_APPROVED` gate. Ergo has its own `ERGO_MODEL_FREE_TIER_CONFIRMED` / `ERGO_MODEL_PAID_USAGE_APPROVED` gate. Missing authorization flags disable those model families even when their feature flags and API credentials are configured. Never set a free-tier flag based only on model name or old quota assumptions.
- The OpenAI-compatible adapter requires a public HTTPS endpoint. A bare public host/path is normalized to HTTPS; explicit HTTP, localhost/private hosts, and embedded URL credentials are rejected. A full /chat/completions endpoint is not appended twice.
- Each of the five assistant reviews may retry transient 429, 5xx, timeout, and network failures up to three attempts. This can increase provider usage; the per-job consent warning must remain visible.
- No account creation, wallet connection, client communication, file upload, task submission, payout, or on-chain action is performed by this worker.

## Current task-execution boundaries

- Text, translation, research, survey, data-labeling, document, and coding task types can produce an actual text/Markdown draft through the five-role pipeline when all consent, provider, rights, and storage gates pass. The quality stage reviews the full draft; the worker requires durable private storage before the job can enter human review.
- Video and audio tasks produce text-only preproduction plans; no video or audio file is rendered. Image tasks use a separate native image executor and require separate per-job media and budget approvals plus the image-provider usage gate.
- Browser automation, software QA, binary transcription, and other categories without a connected executor must remain `executor_not_connected`; they must not be represented as completed work or sent to human review with empty output.
- Human review, manual delivery confirmation, and earnings reconciliation remain separate steps. No external delivery or payment verification is automated.

## Tests

- tests/assistant-consent.test.mjs verifies the dual-consent rule and fail-closed behavior.
- tests/five-assistant-model-reviews.test.mjs verifies that absent per-job consent makes zero model calls.
- tests/ai-model-adapter.test.mjs verifies HTTPS normalization, private-host rejection, and provider error handling.
- tests/assistant-worker-diagnostics.test.mjs verifies model-family usage authorization and non-generative diagnostics.
- tests/assistant-llm.test.mjs verifies the Next.js advice provider fails closed without usage authorization.
- tests/job-checkpoint.test.mjs and tests/five-assistant-model-reviews.test.mjs verify full producer and quality-review outputs survive checkpointing.


## Queue outcome counters

- `completed` counts jobs saved to `review_required`.
- `pausedForHuman` counts jobs only after the lease-scoped pause RPC confirms durable `paused_for_human` state, including interrupted provider requests that must not be replayed automatically.
- `failed` counts jobs whose checkpoint could not be safely paused and was sent to quarantine, or whose processing failed outside the human-pause path. A pause confirmation failure is never reported as a successful human pause.
