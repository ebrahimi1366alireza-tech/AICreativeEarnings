# OmniRoute review: AI model gateway and free-tier routing

- Reviewed: 2026-12-07
- Upstream: https://github.com/cheaper-inference/OmniRoute
- Upstream license: MIT (re-check the exact release tag and its bundled dependencies before deployment)
- Decision: **candidate for isolated evaluation; not approved as a production dependency yet.**
- Project priority: optional cost-control and model-routing infrastructure for AI Creative Earnings. It must not delay the first-income workflow, APK release, or the existing five-assistant pipeline.

## Executive summary

OmniRoute is a self-hosted AI gateway/router that exposes an OpenAI-compatible API and routes requests across configured providers. Its upstream README describes provider selection, routing strategies, quota tracking, prompt compression, and automatic fallback when a provider is unavailable or rate-limited.

This is potentially useful for reducing dependence on a single model provider and giving the five AI assistants a controlled fallback path. It is **not** itself an AI model host, a source of guaranteed free inference, or a grant of free tokens.

**Bring your own provider accounts and credentials.** OmniRoute combines access that the user separately obtains from third-party providers. Each provider's country eligibility, account requirements, API availability, quota, KYC, privacy policy, billing rules, and terms remain in force. A new OmniRoute installation may have no usable route until eligible providers are configured.

## Current upstream claims and how to interpret them

The upstream README currently displays several different catalogue counters in different sections. Its headline also advertises a very large aggregate token number that includes catalogue rows and ended offers. The README's own footnote says that counting shared pools once gives a much smaller figure.

The upstream free-tier reference says to use approximately **116 million documented recurring tokens per month**, counted by shared quota pool rather than by duplicating per-model entries. It separately describes uncapped/rate-limited providers, signup credits, deposit-unlock boosts, and regionally gated quotas. These are upstream catalogue estimates, not guaranteed capacity for this project. Some source pages and catalogue audits have different timestamps, so all provider-level claims must be rechecked before use.

Rules for this project:

- Never repeat the largest README headline as if it were a real personal allowance.
- Do not assume every listed provider or model is available to an Iranian passport holder located in Armenia without an Armenian residence permit.
- Do not count one-time promotional credits as recurring free quota.
- Do not count deposit-unlocked capacity as free under this project's zero-upfront-cost rule.
- Exclude ended, discontinued, unclear, or regionally gated offers unless re-verified.
- A provider marked with a terms-of-service warning such as `avoid` must not be force-enabled.

## Relevance to AI Creative Earnings

Potential benefits:

1. **Five-assistant resilience:** route assistant requests to an eligible alternative when the primary provider reaches a rate limit or is unavailable.
2. **Cost control:** use verified free tiers first and keep paid routes disabled unless the user explicitly approves them.
3. **Provider flexibility:** expose one OpenAI-compatible endpoint to compatible clients, reducing provider-specific integration work.
4. **Usage visibility:** inspect provider quotas and routing outcomes rather than relying on assumptions.
5. **Model comparison:** test Persian-language quality, structured output reliability, latency, and failure rates across models.

Important limitations:

- An OpenAI-compatible endpoint does not guarantee that every provider supports every parameter, tool call, JSON mode, streaming mode, or model feature identically.
- Automatic fallback can silently change model behavior unless routing decisions are logged and constrained.
- A fallback route must never select a paid provider when the project is configured for zero-cost operation.
- Prompt compression may change instructions, Persian wording, structured outputs, or task context; it must be disabled for sensitive or quality-critical tasks until validated.
- OmniRoute is not a substitute for the current Supabase worker, assistant consent checks, privacy filtering, or human review. It must not gain access to passport, residence, KYC, wallet, or payment evidence.

## Provider and privacy screening

The upstream free-tier guide gives examples that illustrate why a provider-by-provider review is required:

- **Kiro AI:** the upstream guide itself marks its terms status as `avoid`. Do not connect or force-enable it unless current official terms are independently reviewed and the warning is resolved.
- **Logfare:** the guide says requests are logged for research. Do not send private project data or user information to it.
- **LongCat:** the guide lists an API-key path and KYC requirement. It is not an assumed eligible route.
- **Cerebras:** the guide describes a promotional credit requiring a payment method; this violates the project's no-card/no-upfront-cost default and is not an approved free route.
- **Vertex AI:** promotional credits and cloud billing eligibility are not equivalent to a recurring no-cost API tier.
- **Gemini and Groq:** possible candidates only after checking current account limits, region/access rules, API terms, and the exact models available to the user's accounts.
- **Pollinations / keyless services:** no credential requirement does not prove privacy, reliability, permission for third-party routing, or unlimited use.

These examples are screening leads, not approvals. Verify the provider's official terms and account dashboard at the time of connection.

## Security and deployment requirements

Before any installation or connection:

1. Inspect the exact tagged release, dependency tree, install scripts, container image, network listeners, authentication defaults, telemetry, logging, and credential-storage implementation.
2. Confirm whether provider credentials are encrypted at rest in the exact deployment mode; inspect how the encryption key is configured and what happens if it is absent.
3. Bind the gateway to a private network or localhost during testing. Never expose an unauthenticated gateway to the public internet.
4. Use a strong gateway API key and restrict access to only the required app/worker.
5. Keep all provider keys, OAuth tokens, cookies, and encryption keys in private environment secrets. Never commit them to Git or place them in client-side app variables.
6. Disable provider request/response body logging where possible. Never send sensitive personal, identity, KYC, wallet, payment, or account data to third-party model providers.
7. Configure an explicit provider allowlist. Paid providers, card-required offers, KYC-gated routes, and terms-unclear routes must be disabled by default.
8. Configure hard cost limits and fail closed: if no approved free route is available, return an error rather than silently switching to a paid provider.
9. Keep human review and the current assistant safety/consent checks unchanged.

## Proposed evaluation plan

1. **Documentation and source review only:** inspect the exact release, license, installation scripts, security model, provider metadata, and current terms.
2. **Isolated installation:** use a disposable Codespaces environment or another private test host. Do not install into the production app, Supabase worker, or APK runtime.
3. **Free-only configuration:** connect only providers whose official terms permit the intended API use and whose account/region requirements are satisfied. Do not add a payment method or paid route.
4. **Non-sensitive test prompts:** use synthetic prompts in Persian and English. Do not use real user data or assistant job payloads.
5. **Compatibility tests:** test OpenAI-compatible chat, streaming if needed, structured JSON, retries, timeout behavior, and the model/provider actually selected.
6. **Fallback tests:** deliberately simulate quota exhaustion and provider failure. Confirm the next route is on the allowlist and remains free.
7. **Quality and cost comparison:** compare Persian quality, factual accuracy, structured-output validity, latency, failure rate, and actual cost against the existing Gemini integration.
8. **Decision gate:** only propose integration after the above tests pass and provider terms/privacy have been checked. Any card request, paid credit, subscription, KYC requirement, unclear term, or unexpected billing pauses that route.

## Integration boundary for this repository

- Keep the current Gemini-based assistant adapter and Supabase worker as the production path until an isolated evaluation demonstrates a measurable improvement.
- Do not change the existing five assistant roles, consent requirements, privacy filter, scheduler, or human-review status rules as part of this evaluation.
- If approved later, place OmniRoute behind a server-side adapter and a strict free-provider allowlist. Never put the gateway key or provider credentials in the browser or APK.
- Do not make the user's phone a required always-on gateway host. Termux can be explored for a short experiment, but a production dependency needs a reliable private host with uptime, secure secrets, monitoring, and predictable network access.
- No installation, provider connection, production configuration change, or paid usage has been authorized by this review.

## Current status

**Repository deployment recipe added / runtime not started / not connected / not tested against this repository's five assistants / not approved for production.**

A pinned Docker Compose definition is now available at `docker-compose.omniroute.yml`; setup instructions are in `docs/OMNIROUTE_LOCAL_GATEWAY.md`. This is not a running installation: a persistent Docker host and provider setup are still required.

The current production Gemini route remains unchanged. This document records a candidate for a later controlled test, not a completed integration.

## Upstream references

- Main repository and README: https://github.com/cheaper-inference/OmniRoute
- Free-tier guide: https://github.com/cheaper-inference/OmniRoute/blob/main/docs/getting-started/FREE-TIERS-GUIDE.md
- Free-tier reference and counting methodology: https://github.com/cheaper-inference/OmniRoute/blob/main/docs/reference/FREE_TIERS.md
- Supply-chain gates: https://github.com/cheaper-inference/OmniRoute/blob/main/docs/security/SUPPLY_CHAIN.md

## Fresh upstream spot-check — 2026-12-11

A second read-only inspection was performed against the upstream repository on 2026-12-11. This updates the evidence snapshot; it is not an installation or compatibility test.

- The upstream `package.json` currently reports version **3.8.56** and an engine range of **Node.js >=22.22.2 <23 or >=24.0.0 <27**. Do not assume the older Node 20 runtime is supported.
- The project provides Docker Compose profiles (including a minimal base profile and optional web/CLI/sidecar profiles). This is a self-hosted service, not a hosted API endpoint supplied by the project.
- The Compose configuration uses persistent local data volumes and a Redis service. Its default published Redis port is loopback-bound, which is safer than exposing unauthenticated Redis to the LAN; preserve that boundary if testing.
- The upstream security policy describes a layered request authorization pipeline, dashboard password/JWT authentication, API-key authentication, and AES-256-GCM encryption for sensitive SQLite values.
- **Important fail-closed requirement:** the same security policy says storage encryption falls back to plaintext passthrough when `STORAGE_ENCRYPTION_KEY` is not set. Any test deployment must generate and set a strong key before adding provider credentials. Verify the actual running configuration rather than trusting the presence of the setting in an example file.
- The upstream README's free-tier headline mixes different catalog concepts and historical/ended offers. Its own methodology says the more conservative recurring figure is approximately **116M tokens/month across 30 documented pools**, with other uncapped, gated, signup-credit, and deposit-unlock categories kept separate. These are catalog estimates, not an account entitlement or guaranteed capacity. The README says its catalogue was audited on 2026-12-06; the linked reference document has older metadata, so provider-level details still need fresh official-source checks.
- The upstream security policy lists 3.8.x as active and older lines as unsupported; re-check the release and support status at the time of any later deployment.

### Updated architecture decision

Do **not** install OmniRoute inside the Next.js/Vercel application or in the Android APK. The sensible future experiment is a separate, private, persistent host running OmniRoute, with the app's server-side adapter connecting to it over a private authenticated network. A Vercel deployment should not be treated as a substitute for the gateway's persistent host, local data directory, Redis service, or process lifecycle.

Before even that isolated test, require:
1. a private host and explicit approval for any hosting cost;
2. `STORAGE_ENCRYPTION_KEY` configured and verified before credentials are entered;
3. gateway authentication enabled, network access restricted, and no public unauthenticated listener;
4. an explicit free-only provider allowlist, with paid, deposit/card-required, region/KYC-unclear, and terms-`avoid` routes disabled;
5. synthetic prompts only, with request-body logging disabled where possible;
6. proof that quota exhaustion never falls back to a paid or disallowed provider.

**Decision remains unchanged:** documentation-only candidate; not installed, not connected, not tested against this app, and not approved for production. Preserve the existing Gemini route until an isolated, free-only comparison proves a measurable benefit.
