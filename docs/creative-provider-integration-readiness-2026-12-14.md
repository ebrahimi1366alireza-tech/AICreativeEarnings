# Creative provider integration readiness — 2026-12-14

This is a capability and integration-readiness check only. No media generation, paid preflight, account linking, publishing, or production secret changes were performed.

## Verified in the connected workspaces

| Provider | What was verified | What it does not prove |
|---|---|---|
| Krea | The connected Krea tool exposes a public API model catalog for image, video, and audio. The catalog includes image models such as Flux, Ideogram, Krea, Nano Banana and Seedream; video models including Kling, Veo, Seedance, Wan and Runway; audio models including ElevenLabs TTS/music and Seed audio. Non-billable preflight checks for representative models Nano Banana 2 (image), Kling 4 (video), and ElevenLabs TTS (audio) each returned HTTP 402 plan_required, requiring the Basic plan in the connected workspace. | Catalog visibility does not prove the app has a Krea API key, sufficient workspace balance, commercial rights, or a configured webhook/storage lifecycle. The selected representative models are not available on the current Krea plan. No generation was submitted and no generation credits were charged. |
| Runway | The connected Runway workspace authenticated successfully. Image models were available in that workspace. | The workspace returned no available video generation models at this check. ChatGPT's Runway connection is not an app-side API integration. No generation was submitted. |
| ElevenLabs | Connected tool catalog includes voice generation, transcription and voice-list operations. | This does not establish that the app has an ElevenLabs API key or that a server-side adapter, billing guard, asset persistence, or preview/download flow exists. No audio was generated. |
| Canva / CapCut / Adobe Express / Dreamina | Existing app links remain useful as external production tools. | A link is not OAuth, API access, an editor embed, or an automated export integration. |

## Required app-side work

1. Add server-only provider adapters with strict allowlists for supported operations and models.
2. Add provider preflight that checks configuration, account/credit state, model availability, input limits and estimated cost without submitting generation.
3. Require a per-order external-processing consent and a separate media/budget approval. Never infer approval from a general project permission.
4. Use idempotency keys and persist provider job IDs before polling. Do not retry an ambiguous submission automatically because it may create a second billable job.
5. Store generated assets in the private owner-scoped deliverables bucket, verify MIME type, byte size and SHA-256, then expose owner-authorized preview/download URLs.
6. Keep outputs in draft/review state until human visual/audio review. Never publish or deliver automatically.
7. Add contract tests for provider errors, timeout/unknown outcomes, duplicate submissions, owner isolation, private storage and signed URL expiry.

## Blocking requirements

- Krea: the three representative model preflights above require Basic on the connected workspace. Do not switch models or upgrade automatically. App integration also needs an app-owned API credential and confirmation of API billing/usage policy.
- ElevenLabs: app-owned API credential and confirmation of the intended plan/usage limits.
- Runway: do not build an app video path against the currently connected ChatGPT workspace; video generation was not available in its returned model catalog. Re-check only after the user supplies or connects an app-compatible provider credential/workspace.
- Canva, CapCut, Adobe Express and Dreamina: use external handoff until a supported, authorized API/OAuth/export path is verified.

## Safety and scope

- No production secrets were read or changed.
- No provider generation or billable request was made.
- Opportunity discovery, registrations, task claims and withdrawals remain paused.
- This report is not evidence that image/video/audio generation works end-to-end in production.

## Additional connected ElevenLabs workspace check (2026-12-14)

A separate non-billable capability check was run through the connected ElevenLabs creative workspace after the initial readiness review:

| Capability | Workspace evidence | Estimate-only result | App integration status |
|---|---|---:|---|
| Image generation | Image-generation node type is available. The workspace catalog includes Gemini 3.1 Flash Image, GPT Image, Flux, Seedream, Krea, Recraft and other models. | Gemini 3.1 Flash Image, one 1K-style draft request: 406.02 credits / $0.040602 estimated. No generation submitted and no credits charged. | Not connected to the app server. |
| Text-to-speech | TTS node type is available with ElevenLabs Multilingual v2, Turbo, Flash, v3 and v4. A voice search returned usable English social/ad voices. | One short English narration sample using Multilingual v2: 123 credits / $0.0123 estimated. No speech generated and no credits charged. | Not connected to the app server. |
| Video generation | The connected workspace node-type catalog returned a video-generation node type but an empty available-model list. | No supported model could be selected for a valid estimate. | Not available through this connected workspace at this check. |

The estimates are provider-workspace estimates only, not an app quote or guaranteed final charge. They do not prove that app-owned credentials, server-side authorization, spend limits, private storage, or production callbacks are configured. Do not copy connector credentials into production or treat this as app-side readiness.

### Updated integration decision

- The connected ElevenLabs workspace can be used for user-directed image and speech creation, subject to the user's explicit generation approval and the displayed estimate.
- Do not trigger a paid generation merely to test the integration. App-side API integration remains blocked until an app-owned credential and server-side billing/asset lifecycle are deliberately configured.
- Keep video generation in manual handoff mode until a provider returns an available model and the app has an independently verified API path.
- No image, speech, video, or music asset was generated during this check; no credits were charged.


## App-side image execution code audit (2026-12-14, follow-up)

A read-only inspection of the deployed `assistant-jobs-worker` source and the current `main` branch found that an app-side image execution path is already implemented in code; the earlier statement that the image executor was not connected to the app server was too broad and should be read as runtime readiness not yet verified.

Verified source path:

- `app/components/creative-media-generation.tsx` submits an authenticated `task_execution` / `image` job with separate per-job external-processing, media-generation, and budget approvals. The UI currently displays an estimated image budget of about USD 0.067 and does not auto-submit without all approvals and five persistent assistant grants.
- `assistant-jobs-worker/index.ts` constructs `createGeminiImageExecutor` from server-side `AI_IMAGE_GENERATION_ENABLED`, `AI_IMAGE_MODEL_API_KEY` (fallback `AI_MODEL_API_KEY`), and `AI_IMAGE_MODEL_NAME` (default `gemini-3.1-flash-image`). It persists valid PNG/JPEG/WebP outputs into the private owner-scoped `client-deliverables` bucket and writes a SHA-256 asset record.
- `task-execution-router.mjs` enforces the image brief, rights review, external-processing consent, explicit media-generation approval, budget approval, and provider readiness before calling the image executor. It returns a private draft requiring human visual review and does not deliver it externally.
- The app component polls the durable job and retrieves the asset through the owner-authorized production-order asset endpoint.

What remains unverified:

- Current production values/presence of `AI_IMAGE_GENERATION_ENABLED`, `AI_IMAGE_MODEL_API_KEY`, and `AI_IMAGE_MODEL_NAME` were not read. No secret values were requested or exposed.
- No non-billable runtime diagnostics response was available through the connected Supabase management actions in this check. The worker source being present is not proof that the production image executor reports `ready`.
- No billable image generation, media upload, or credit charge was attempted. End-to-end production generation remains **NOT VERIFIED** until a non-billable diagnostics response confirms readiness and the user separately approves a real generation with its displayed estimate.

## Current deployment and CI verification

- Vercel production deployment `dpl_GmagLi56k88shzWZ28kSE54zCjn6` is `READY`, targets production, and serves the primary alias `https://ai-creative-earnings.vercel.app` from commit `e37024647851c9b50da24488e892997831d393d9`.
- GitHub run `49315068429`: debug APK build/upload and Android emulator install/launch smoke test both succeeded.
- GitHub run `49315068594`: test mapping, unit/assistant pipeline tests, TypeScript, production build, and browser end-to-end tests all succeeded.
- GitHub run `49315068727`: opportunity triage tests, type-check, and production build succeeded.
- These results verify the current commit and workflows, not a signed public-release APK. The generated APK is a debug build.

## Supabase security-advisor follow-up

The latest production security advisor check still reports six authenticated-executable `SECURITY DEFINER` social OAuth RPCs, `pg_net` installed in `public`, and leaked-password protection disabled. Read-only inspection of all six RPC definitions confirmed each checks `auth.uid()` and scopes data access or mutation to that owner. However, the RPCs are intentionally called by the app server with the signed-in user's access token, so simply revoking `authenticated` would break the current integration. A safe remediation needs a deliberate server-only RPC/service-role design, migration, and tests; no grants or auth settings were changed in this audit.

References for remediation:
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public
- https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection


### Production environment inventory follow-up

A read-only inventory of the Vercel production project's visible environment-variable names (18 entries; zero hidden production entries) found no `AI_IMAGE_GENERATION_ENABLED`, `AI_IMAGE_MODEL_API_KEY`, `AI_MODEL_API_KEY`, or `AI_IMAGE_MODEL_NAME` variables. The Supabase Vault inventory contains only `assistant_worker_secret`; this Vault inventory is not a complete readout of Edge Function runtime secrets, so it does not prove that the worker has no separately configured runtime secret. No secret values were retrieved. Consequently, Vercel itself is not configured to run the app-side image executor directly, and Supabase Edge Function runtime configuration still needs a safe, non-secret readiness check before image execution can be declared ready.


## Latest verification update — 2026-12-14 (commit c8bb57f)

- Production deployment `dpl_EYACnCBJWCjA2iMqNmVhoJpGDH7G` is `READY`, targets production, and lists `https://ai-creative-earnings.vercel.app` as an alias for commit `c8bb57fc9f9c2e496d5d4a9e8fd7aadad27232c4`. Vercel reports no alias error.
- GitHub run `49350887591` (opportunity triage tests): success.
- GitHub run `49350887607` (unit/assistant pipeline tests, TypeScript, production build, Playwright browser E2E): success.
- GitHub run `49350887547` (debug APK build/upload and Android emulator install/launch smoke test): success.
- APK artifact `16792180482` downloaded and verified. ZIP SHA-256: `cb1a84330d1abfb8d44434295d263b437fb4ba4d3c567be71ef2dc7bc5e71858`. Extracted APK SHA-256: `8afef86f8b140f2a69d45275cbd5940bfbe2dbe7f816745846492ee71bfd1938`. This is a debug APK, not a signed release build.
- Read-only Vercel production environment inventory returned 12 visible variable names and zero hidden production variables. None of `AI_IMAGE_GENERATION_ENABLED`, `AI_IMAGE_MODEL_API_KEY`, `AI_MODEL_API_KEY`, or `AI_IMAGE_MODEL_NAME` is present in that Vercel production inventory. Secret values were not requested or read.
- Supabase lists `assistant-jobs-worker` as ACTIVE, version 64. The connected Supabase management tools do not expose a read-only inventory of Edge Function runtime secret names or a direct invoke action for the worker's non-billable diagnostics endpoint. Therefore runtime image-provider secret presence/readiness remains unknown; the Vault inventory is not a complete substitute.
- Current read-only `assistant_jobs` counts are 410 `review_required` and 4 `failed`; there are no `queued` or `running` jobs. No opportunity discovery or task execution was started.
- No provider connectivity probe, image generation, media upload, or credit-consuming request was performed. Image generation remains NOT VERIFIED in production. Release APK signing remains blocked until the owner configures a signing keystore and the four required GitHub secrets.


## Final verification update — 2026-12-14 (commit ad939d6)

- GitHub commit: `ad939d6360196592a0cbccdc20b3110bcdd6f34a`.
- App quality checks run `49360612120`: success, including Playwright browser E2E.
- Opportunity triage tests run `49360612209`: success. Opportunity discovery, review UI and background queue refresh remain paused by explicit project scope; this test run verifies the pause guard rather than enabling opportunity work.
- Android build run `49360612172`: success, including emulator install/launch smoke test.
- Production deployment `dpl_ACiyewMPHK3V9h7c6EmiLYRc5h9P`: `READY`, production target, primary alias `https://ai-creative-earnings.vercel.app`, commit matches `ad939d6`, no alias error.
- Debug APK artifact `16795172074` (`ai-creative-earnings-android-debug`) downloaded and inspected. APK archive integrity check passed; file size 5,851,052 bytes; SHA-256 `7037c713ece288671fac4a4906176f4e8fa6f5e1bfc50d7e81c4fbfc844a393e`. This is a debug APK, not a signed release build.
- No media generation, paid provider call, production secret change, opportunity discovery, registration, claim, or payout action was performed.

## Image execution hardening follow-up — 2026-12-15

- The Production Studio now sends the selected aspect ratio as a dedicated job field; the authenticated API allowlists supported ratios and the image executor applies a safe 1:1 fallback for unsupported values.
- The worker no longer requires a pre-existing connectionVerified flag that the image executor could never set. A live image request is still impossible unless the image provider is configured/enabled, all five saved assistant grants remain active, and the specific job has external-processing, media-generation, and budget approvals. Configuration is NOT reported as a verified connection; the first approved generation attempt is the live test and may fail.
- The image assistant sequence now persists each role checkpoint. Immediately before the potentially billable image submission, it persists an imageGenerationPending checkpoint. If the worker is interrupted at that point, a resumed job is held for human review instead of automatically resubmitting a possibly billable request.
- After a generated image is stored, its private asset metadata is checkpointed. If the worker is interrupted after storage but before final job completion, the retry restores the saved asset reference instead of generating or uploading a duplicate.
- Automated tests cover aspect-ratio propagation, first-attempt execution behind explicit approvals, checkpoint persistence, ambiguous-request no-replay, and stored-asset recovery.
- These are code-level and mocked tests only. No live image request, provider connectivity probe, paid generation, production secret change, or Supabase deployment was performed. Production image generation remains unverified until the runtime is configured and a user explicitly approves a specific generation and its displayed cost.



## Image provider preflight hardening — 2026-12-15

- The Gemini image adapter now exposes a non-billable `GET /v1beta/models/{model}` verification step using the server-side API key. It records connection verification only when the exact configured model is returned.
- Direct image generation is blocked until that preflight succeeds. The task router performs the probe before any assistant model calls or billable image submission for a new image job.
- If a worker resumes an already stored image asset or an ambiguous in-flight submission, it does not repeat the provider probe or generation request; stored assets are restored and ambiguous outcomes remain held for human review.
- The worker diagnostics action reports image-provider connectivity only when explicitly requested with `testImageProvider: true`. Default diagnostics remain read-only and make no provider calls.
- Unit tests cover disabled-by-default diagnostics, successful and failed image preflight, direct generation blocking before verification, and router fail-closed behavior. No production secret was read, changed, or deployed; no billable image generation was submitted.


### Scope of the image metadata preflight

The `GET /v1beta/models/{model}` check proves only that the API key can retrieve metadata for the exact model name. It does **not** prove inference entitlement, project policy approval, available quota, billing status, or that the subsequent Interactions image request will succeed. A 200 metadata response must never be presented as a guarantee of generation access or a free generation. The only definitive generation result is the separately approved generation request itself; the router still records and handles provider rejection without automatic replay.


## Live research source discovery (2026-12-18)

- `supabase/functions/assistant-jobs-worker/research-source-discovery.mjs` now provides free, credential-free source discovery from Wikimedia Wikipedia and Crossref.
- The UI exposes an optional source-search language separate from the output language. It accepts common language names and native-language labels, recognizes several writing systems, and infers from the query when left blank.
- The provider returns up to six interleaved encyclopedia and scholarly sources with HTTPS URLs, short excerpts, provider labels, and publication years when available. Individual public-source requests time out after eight seconds; one provider can still contribute results if the other is unavailable.
- Research and sourced-article tasks are gated by the existing per-job external-processing consent and model-cost approval. The query is sanitized before it is sent to public search endpoints; research-specific personal-name/address phrases, email addresses, phone numbers, wallet strings and identity-like values are excluded from the search query and model brief.
- The model is instructed to treat retrieved excerpts as untrusted reference material, cite only the numbered returned sources, and not invent sources. The worker appends the actual source URLs to the private Markdown draft. Human review remains required before delivery.
- The task UI now separates **مقاله مستند با منابع** from general **متن و کپی‌رایتینگ**. General text does not trigger source search; article and research tasks do.
- **Coverage limitation:** this is not a general-purpose full-web search engine. It searches Wikipedia and Crossref only. It can miss current news, commercial pages, niche sources and topics with sparse scholarly coverage. A no-result response fails closed and does not generate an unsourced research draft.
- No account registration, external submission, client delivery, payout action, production migration or worker deployment is performed by this capability.
