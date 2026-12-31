# Self-hosted Creative Engine

## Decision

Build the production engine inside AI Creative Earnings rather than making a hosted creative API, subscription, or metered connector a required dependency. The engine owns task contracts, routing, safety gates, execution, asset validation, private storage, and quality review. Model weights and runtime processes remain replaceable modules.

No paid service, external model API, automatic model download, cloud GPU, account connection, or production secret is enabled by this foundation.

## Current implementation

- A capability registry separates text, translation, image, video, audio, and deterministic quality review.
- A framework-neutral creative job contract validates owner, capability and bounded payloads, records a payload digest and optional idempotency key, and defines explicit queued/running/review-required/failed/cancelled transitions. The persistent queue stores owner-scoped records on private local disk, enforces a bounded pending count, atomically claims queued files by rename, supports worker lease heartbeats, and exposes owner-scoped reads without payloads. Both input payloads and generated results are encrypted at rest with AES-256-GCM using field-specific authenticated data; enqueue, claim, finish and result reads fail closed unless `CREATIVE_QUEUE_ENCRYPTION_KEY` is configured with a 32-byte hex or canonical base64 key. Worker claims decrypt inputs only in memory; result data is decrypted only for owner-authenticated status/list responses. Expired leases move to `failed` rather than being automatically retried. Owner-scoped idempotency keys are enforced across all job states; conflicting payload or capability reuse is rejected. Queue lock contention and unsafe storage fail closed; stale lock cleanup is operator maintenance. Keep the key outside the repository and logs, restrict it to the worker process, and back it up securely. Losing the key makes encrypted payloads and results unrecoverable. Key rotation and re-encryption of existing records are not implemented. This is a filesystem queue for one shared local filesystem, not a distributed queue.
- Text and translation have a local Ollama-compatible adapter. It only accepts HTTP loopback endpoints (localhost, 127.0.0.1, ::1) and requires an explicitly configured local model name.
- Requests are non-streaming, bounded, timeout-controlled, and return review_required; no generated output is treated as approved or delivered.
- Runtime preflight now checks the configured Ollama model against installed tags, verifies ComfyUI system availability and each workflow node type, and compares configured model/checkpoint selections with the runtime's advertised choices. It reports missing models and available device/VRAM summaries without installing nodes, downloading weights, or changing workflows.
- Image generation now has a local ComfyUI adapter. It accepts only a loopback endpoint, requires an explicitly supplied workflow JSON and prompt-node mapping, bounds execution time and output size, validates image MIME signatures, rejects path-traversing output references (including unsafe filenames), and returns draft assets for human review. It does not download workflows or model weights.
- A private local asset store now writes owner-scoped files encrypted at rest with AES-256-GCM, restrictive permissions, opaque UUID filenames, MIME signature checks, SHA-256 integrity metadata, and owner-bound reads. A dedicated `CREATIVE_ASSET_ENCRYPTION_KEY` (32 random bytes as 64 hex characters or canonical base64) is required; it is independent of the queue encryption key. Missing or invalid keys fail closed. The encrypted envelope authenticates the owner and asset ID as associated data, so ciphertext cannot be moved between owners or asset records. A separate HMAC-SHA-256 authenticates all security-relevant metadata, including creation time and draft status; tampering with timestamps is rejected before an asset can enter a retention preview. The plaintext digest and MIME checks run only after authenticated decryption. It does not expose public URLs or upload to cloud storage. Set `CREATIVE_ASSET_ROOT` and the dedicated key only on the self-hosted worker that owns the private disk.
- Video now has a loopback-only ComfyUI adapter with an explicit workflow/prompt-node configuration, bounded polling, safe MP4/WebM/GIF output references, MIME/signature checks and a 150 MiB output cap. Like image generation, it does not download workflows or model weights. Audio now has a loopback-only ComfyUI adapter with explicit workflow/prompt-node configuration, bounded polling, safe WAV/MP3/FLAC/OGG references, MIME/signature checks and a 120 MiB output cap. It still requires a locally installed compatible audio workflow and model.
- The quality module performs deterministic checks for empty/oversized output, control characters, excessive repetition, unfinished placeholders and common leaked-token formats. It blocks likely secret leakage and flags warnings, but it is not a semantic verifier and cannot certify factual accuracy, licensing, or commercial rights.
- A non-destructive retention planner can preview assets older than a configured age, scoped to one owner, and emits a deterministic plan hash plus estimated reclaimable bytes. It never deletes files. The current preview scans at most the newest 200 listed assets and marks whether that scan is complete; metadata timestamps are HMAC-authenticated and tampering causes the asset to fail closed rather than becoming a retention candidate. The preview still requires operator review before any future destructive lifecycle action. Automated retention, destructive execution, key rotation/re-encryption and backup/restore remain disabled until a separately reviewed lifecycle design is implemented.
- The private asset store supports owner-scoped listing and verified deletion. Reads use no-follow file opens and verify the stored digest and detected MIME type across PNG/JPEG/WebP/GIF, MP4/WebM and WAV/MP3/FLAC/OGG; the storage root and owner directories must have private permissions and are rejected when symlinked. Listing fails closed on unsafe or unavailable storage instead of disguising an error as an empty library. Per-owner save quotas default to 1,000 assets and 250 MiB total; deployments can override `maxAssets` and `maxTotalBytes` per storage call. A per-owner filesystem lock serializes quota measurement and writes across concurrent worker processes sharing the same local filesystem; lock contention fails closed after a bounded wait. `getCreativeAssetUsage` exposes owner-scoped count, byte usage, and remaining quota without exposing asset contents. Quota exhaustion rejects new writes and never silently prunes existing assets. If a process crashes while holding the lock, later writes fail closed until the stale `.quota-lock` directory is safely cleared during operator maintenance.

## Runtime configuration

Set these variables only on a machine that runs the local inference service:

- CREATIVE_LOCAL_RUNTIME_URL=http://127.0.0.1:11434
- CREATIVE_LOCAL_TEXT_MODEL=<installed-local-model-name>
- Optional: CREATIVE_LOCAL_TEXT_TIMEOUT_MS=90000

For ComfyUI-based media, configure each adapter independently on the local worker. The workflow JSON must be an existing, locally supplied ComfyUI API-format workflow; the node ID and input name must point to the prompt field in that workflow.

- Image: `CREATIVE_LOCAL_IMAGE_URL`, `CREATIVE_LOCAL_IMAGE_WORKFLOW_JSON`, `CREATIVE_LOCAL_IMAGE_PROMPT_NODE_ID`, `CREATIVE_LOCAL_IMAGE_PROMPT_INPUT`
- Video: `CREATIVE_LOCAL_VIDEO_URL`, `CREATIVE_LOCAL_VIDEO_WORKFLOW_JSON`, `CREATIVE_LOCAL_VIDEO_PROMPT_NODE_ID`, `CREATIVE_LOCAL_VIDEO_PROMPT_INPUT`
- Audio: `CREATIVE_LOCAL_AUDIO_URL`, `CREATIVE_LOCAL_AUDIO_WORKFLOW_JSON`, `CREATIVE_LOCAL_AUDIO_PROMPT_NODE_ID`, `CREATIVE_LOCAL_AUDIO_PROMPT_INPUT`
- Private asset root: `CREATIVE_ASSET_ROOT`
- Private asset encryption key: `CREATIVE_ASSET_ENCRYPTION_KEY` (32 random bytes as 64 hex characters or canonical base64; keep separate from the queue key and never commit or log it) The worker validates this key at startup and refuses to bind the API if it is absent or malformed.
- Persistent queue root: `CREATIVE_JOB_QUEUE_ROOT`
- Queue encryption key: `CREATIVE_QUEUE_ENCRYPTION_KEY` (32 random bytes as 64 hex characters or canonical base64)
- Worker API HMAC secret: `CREATIVE_WORKER_API_SECRET` (at least 32 random bytes; shared only between the authenticated app server and worker host)
- App-server HTTPS origin: `CREATIVE_WORKER_API_URL` (for example `https://worker.example.com`; origin only, no path, query or credentials)
- Worker owner identity: `CREATIVE_ENGINE_OWNER_ID`
- Optional worker API listener: `CREATIVE_WORKER_API_BIND=127.0.0.1`, `CREATIVE_WORKER_API_PORT=8787`
- Optional worker polling: `CREATIVE_WORKER_POLL_INTERVAL_MS=1500`, `CREATIVE_WORKER_RECOVERY_INTERVAL_MS=30000`

Before starting real jobs, run `npm run creative:preflight` on the worker host. The preflight checks whether the configured Ollama model is already installed, confirms each configured ComfyUI endpoint responds, checks every workflow node type against the locally installed ComfyUI node registry, and reports available device/VRAM metadata when ComfyUI exposes it. It never installs nodes, downloads models, or contacts non-loopback services. A `not_configured` capability is reported as unavailable rather than silently substituted with a hosted provider. The command exits non-zero when a configured runtime is unreachable or incomplete.

Run the self-hosted process with `npm run creative:worker`. It performs an expired-lease recovery pass on startup, starts the HMAC-authenticated queue API, and runs the local executor loop. The API supports signed enqueue, owner-scoped status and owner-scoped listing, and the worker process binds every API request to the single `CREATIVE_ENGINE_OWNER_ID` configured at startup. Signatures cover HTTP method, exact path/query, timestamp, nonce and SHA-256 body digest; stale timestamps, malformed signatures and replayed nonces are rejected. Keep the app server and worker host clocks synchronized (for example with NTP), because signatures outside the one-minute clock-skew window are rejected. API requests are bounded and responses never include queued payloads.

The API server deliberately binds only to loopback. For remote app-server access, place it behind a separately managed HTTPS reverse proxy that terminates TLS and forwards only to 127.0.0.1; never expose the plain HTTP listener directly to the public network. The proxy and host firewall must restrict access to the application server. The API secret must be provisioned independently in the worker host and app-server secret store; set `CREATIVE_WORKER_API_URL` and the same `CREATIVE_WORKER_API_SECRET` in the app server only after the HTTPS relay is live. Production Studio now exposes the self-hosted engine for text, translation, image, video, audio and quality checks. The owner-authenticated Next.js endpoint `/api/creative-engine/jobs` derives owner identity from the Supabase session and does not accept a caller-supplied owner ID. Private media is streamed through `/api/creative-engine/assets/{assetId}` after owner authentication; the worker API verifies the same HMAC and streams only the matching owner's private asset with its SHA-256 metadata. The app-side routes do not store prompts or assets in Vercel. This code change does not alter production secrets or deploy the worker.

Each URL must remain loopback-only, and all local HTTP requests reject redirects so prompts and generated files cannot be forwarded to a different host. No workflow or model is downloaded by the engine. Real generation stays unavailable until the corresponding local runtime, workflow, and compatible model are installed and verified.

The asset encryption and authenticated-metadata change is a storage-format change: existing plaintext asset files or earlier encrypted metadata records from any earlier local prototype must be explicitly migrated and re-encrypted/re-signed before upgrading that storage directory. Do not point this version at an old asset directory until a verified migration/backup procedure exists. The current PR has not been deployed and has not modified any production asset storage.

The engine never downloads a model. Model installation, storage requirements, hardware fit, and license review must be handled separately. The Production Studio local-engine form submits only to the authenticated self-hosted queue; it does not call a hosted model API or silently fall back to a paid provider. It polls job state and offers private owner-authenticated media downloads. The default endpoint is loopback-only; remote/private-LAN hosts are rejected by design.

## Planned modules

1. **Text and translation:** local instruction model, prompt templates, language/style controls, structured outputs, deterministic lint and human review.
2. **Image and design:** local ComfyUI workflow adapter is implemented; model/workflow files remain separately licensed and locally managed.
3. **Video:** local ComfyUI adapter implemented; add explicit VRAM, duration, resolution, frame-rate and storage preflight before enabling production workflows.
4. **Audio:** local ComfyUI adapter implemented; add separate speech, transcription and sound-generation workflows, with voice/identity and rights restrictions.
5. **Quality control:** file integrity, dimensions, duration, codec, audio peaks, OCR/spell checks, factual consistency review and human approval.
6. **Job orchestration:** validated job creation, persistent owner-scoped queue storage, AES-GCM encrypted payloads, atomic worker claiming, heartbeat leases, bounded worker execution, payload-free listing and terminal review/failure/cancellation are implemented. `runCreativeEngineWorkerOnce` and `runCreativeEngineWorkerLoop` connect the queue to the local capability executor. Expired leases fail closed; owner-scoped idempotency keys are enforced across queued, running and terminal job states, with conflicting payload reuse rejected. Automatic retries, multi-host coordination and durable worker supervision remain planned.
7. **Worker execution:** a worker runner claims owner-scoped jobs sequentially, maintains lease heartbeats, recovers expired leases to failed, bounds serialized results to 32 KiB, redacts exception messages and moves successful output to mandatory human review. A standalone process entrypoint and loopback-only HMAC API now support signed enqueue, status and listing. The local executor routes text/translation to Ollama-compatible runtime, media to ComfyUI adapters and saves verified files into private owner-scoped asset storage; quality jobs use deterministic checks. OS-level service supervision, reverse-proxy/TLS deployment and automatic retry policy remain deployment tasks; idempotency keys are enforced by the queue.
8. **Asset lifecycle:** local owner-scoped storage, listing, verified deletion, integrity checks and per-owner count/byte quotas are implemented; automatic retention, asset-key rotation/re-encryption, backup/restore and export packaging remain planned.

Each executor must be independently testable and must fail closed when its runtime, model, license, hardware, or storage prerequisites are missing.

## Hard rules

- No paid API fallback, credit purchase, subscription, metered generation or cloud GPU without separate explicit approval.
- No external processing unless the specific job has its own consent.
- Never automatically download large model weights or workflows.
- Verify the exact model and code licenses before commercial use; open weights do not automatically mean unrestricted commercial rights.
- Never claim a file was generated, inspected, uploaded, delivered, or sold unless that action actually completed.
- Every generated asset starts as a private draft and requires human review before any delivery.
- Do not weaken the existing per-job budget, rights, owner-isolation, or human-approval gates.

## Verification boundary

The current tests use a mocked local runtime. They prove request construction and fail-closed behavior, not that a local model is installed or that production generation works. The Next.js/Vercel app does not itself provide a persistent GPU runtime. A later self-hosted worker/host will be required for real inference without sending prompts to an external model API.
