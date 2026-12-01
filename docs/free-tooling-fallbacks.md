# Free tooling and fallback stack

This document tracks tools that support AI Creative Earnings without silently adding paid services, production dependencies, or account commitments.

## Current project baseline

| Capability | Current state | Decision |
|---|---|---|
| Cloud development | GitHub Codespaces / Dev Container | Keep as primary while quota is available |
| Coding agent | OpenCode CLI is installed by the Dev Container post-create command | Keep; model/provider usage may have separate limits or costs |
| CI | GitHub Actions | Keep existing quality checks as the automated gate |
| Database and authentication | Supabase | Keep; do not migrate or duplicate user data for a speculative fallback |
| Web extraction | Firecrawl connector is available in the ChatGPT tool environment | Use only with an explicit per-task credit budget; never enable paid overages |
| Agent skills | Reviewed project-scoped skills are proposed in PRs #83 and #84 | Not on main until separately reviewed and merged |

## Free and open-source tools to prepare

### Browser testing: Playwright

Purpose: deterministic browser tests for the dashboard, opportunity add flow, authentication boundaries, and responsive mobile layout.

Install policy:
- Add as a development-only dependency, never a production dependency.
- Pin the version and commit the lockfile.
- Run Chromium tests in GitHub Actions; do not require the owner to tap test controls on Android.
- Keep tests independent of real payment, wallet signing, external LLM calls, and real account creation.
- Do not install browser binaries into the production deployment.

Status: `@playwright/test` 1.65.1 is pinned as a development dependency, with Chromium smoke tests configured in GitHub Actions. The CI run must pass before treating the setup as verified.

### Search: SearXNG

Purpose: self-hostable metasearch fallback for discovery research.

Status: approved as an optional research service, not an application dependency. It needs a reachable host; running it is not automatically free. Do not deploy it or expose a public instance until a genuinely free, secure host is confirmed. Search results remain leads, not eligibility evidence.

### Web extraction: Firecrawl

Purpose: turn discovered platform pages into readable source material.

Status: connected tool already available in the research environment. Use capped free credits only. Set a maximum credit budget for each operation; no paid plan, card, or overage authorization.

### Cloud development fallback: Google Cloud Shell

Purpose: browser-based terminal from Android if Codespaces is unavailable or its quota is exhausted.

Status: fallback only. It is not an always-on server. Keep important work in GitHub; do not treat its home directory as the only copy.

### Agent orchestration: OpenHands and Goose

Purpose: optional agent runners for coding and multi-step workflows.

Status: evaluate later in isolated, disposable workspaces. Both need a runtime host and model/provider configuration; open-source software does not make compute or model inference free. Never give an agent production secrets, wallet keys, or permission to merge/deploy.

### Cloud workspace alternatives: DevPod and Coder

Purpose: provision reproducible remote development workspaces.

Status: architecture options only. They orchestrate infrastructure; they do not provide free compute by themselves. No cloud VM or paid provider should be created.

### Lightweight hosting and automation: Cloudflare Workers/D1/R2, Deno Deploy, n8n, Activepieces

Purpose: possible future hosting or workflow alternatives for small independent services.

Status: evaluate against current official free-tier limits before use. Do not duplicate Supabase data or move production workloads until a measured need exists and migration/rollback tests pass. Self-hosted n8n/Activepieces still need a host.

### Browser-use agents

Purpose: automate supported browser tasks where a deterministic Playwright test is insufficient.

Status: research-only. Do not use for platform signup, identity checks, financial actions, bypassing access restrictions, or unattended submissions. Prefer Playwright for repeatable QA.

## Rollout order

1. Add Playwright as a development-only test tool and run it in GitHub Actions.
2. Add a documented Cloud Shell recovery procedure for Android-only access.
3. Add a SearXNG adapter only after a free and secure host is identified; keep Firecrawl as a separately budgeted extractor.
4. Evaluate OpenHands/Goose in an isolated workspace after the existing five assistants are stable.
5. Revisit hosting/automation alternatives only when actual Supabase or deployment limits require it.

## Non-negotiable safeguards

- No paid subscription, cloud VM, paid model inference, API overage, or account upgrade without explicit approval.
- No production secrets, passwords, OAuth tokens, private keys, or seed phrases in repository files or agent prompts.
- No automatic merge, deploy, production database migration, or external financial action.
- Every opportunity must retain evidence and an explicit eligibility status; search presence is not proof of eligibility.
- Keep the existing Supabase database as the source of truth until a tested migration is explicitly approved.
- Prefer automated CI checks. Ask the owner to interact only for genuine human-only steps such as CAPTCHA, OTP, identity verification, consent, or financial approval.
