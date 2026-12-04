# Experiential Labs / Experiential: Integration Evaluation

**Status:** Research note only. Not integrated or deployed.  
**Reviewed:** 2026-12-04  
**Target project:** AI Creative Earnings

## Upstream project

- Repository: https://github.com/experientiallabs/experiential
- License: Apache-2.0 (verify the current upstream LICENSE before redistributing or embedding components).
- Project focus: an open-source AI gateway and agent/coding workflow ecosystem.

## Potential value to AI Creative Earnings

1. **Unified model gateway** — evaluate whether the gateway can provide one interface to multiple model providers, including hosted APIs and self-hosted/local models.
2. **Provider and model routing** — assess routing, fallback, and model selection for the app's AI assistants.
3. **Spend and usage controls** — investigate per-provider/per-model usage accounting, budgets, and guardrails to prevent unexpected API spend.
4. **Coding-agent workflow** — assess `exp-code` as a possible development helper for repository maintenance and multi-step coding tasks. It is not a substitute for production application workers without a separate security and runtime review.

## Constraints and cautions

- Open-source software does not make third-party model inference free. Hosted model providers may charge separately; local inference still requires compute, storage, and operational resources.
- Do not assume hosted free tiers, free credits, or account eligibility. Confirm current terms, geographic availability, identity/payment requirements, quotas, and model access before relying on them.
- A gateway is not itself an income/opportunity marketplace and does not complete the app's earnings engine.
- Do not send user credentials, wallet secrets, passport/KYC documents, or other sensitive data to an external agent or provider.
- Any coding agent must run with least-privilege repository access, isolated execution, explicit approval for destructive actions, and auditable logs.
- Do not deploy a local-only gateway process directly on Vercel serverless functions. If adopted, evaluate a separately hosted service or a supported hosted API and document the operational/security boundary.

## Proposed evaluation sequence

1. Read the upstream README, setup instructions, architecture, security guidance, license, and release notes at the exact revision selected for testing.
2. Build a disposable proof of concept outside production using non-sensitive test data.
3. Verify provider compatibility, model routing/fallback, API authentication, streaming, timeout/retry behavior, and usage/budget reporting.
4. Measure actual costs and confirm whether any genuinely usable no-card/free model path exists for the user's account and region.
5. Review data retention, telemetry, outbound network access, secrets handling, sandboxing, and agent tool permissions.
6. Compare the result with the current AI Creative Earnings assistant pipeline and Supabase job/consent architecture.
7. Only propose integration after a documented pass/fail review. Keep it optional and feature-flagged; do not replace the existing pipeline by default.

## Decision

**Keep on the candidate-tools list; do not integrate yet.** The most promising areas are model gateway/routing and controlled coding assistance. The decisive blockers to resolve are real operating cost, hosting/runtime fit, provider eligibility, and security isolation.

## Source

- Upstream repository: https://github.com/experientiallabs/experiential
