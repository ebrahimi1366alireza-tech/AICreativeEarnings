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
