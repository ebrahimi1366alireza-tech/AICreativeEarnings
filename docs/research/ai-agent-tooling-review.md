# AI Agent Tooling Review

**Project:** AI Creative Earnings  
**Status:** Candidate tools recorded for technical evaluation  
**Date added:** 2026-12-02  
**Repository branch:** `feature/reference-match-dashboard`

These are developer/infrastructure tools, not paid-work marketplaces. They must not be counted as income opportunities. None is approved for production installation or automatic execution yet.

## 1. FreeLLMAPI
- Repository: https://github.com/tashfeenahmed/freellmapi
- Purpose: Self-hosted OpenAI-compatible gateway that aggregates free-tier LLM providers, routes requests, tracks quotas, and supports custom compatible endpoints.
- Potential project use: Reduce the cost of the AI assistant/model gateway and provide provider fallback.
- Important constraints: Free capacity depends on third-party provider quotas, keys, policies, and availability; it is not guaranteed or unlimited. The repository describes a delayed monthly catalog snapshot for free installs and a paid live catalog. The project advertises 87 providers and 1,313 endpoints; verify the live supported-provider list before relying on those figures.
- Evaluation: High priority for a proof-of-concept. Test provider key handling, secret encryption, rate limits, failover, logging, data retention, and whether a server-side deployment fits the current architecture.
- License stated by upstream README: MIT.

## 2. Lemo-Opuscar
- Repository: https://github.com/lemomo-ai/lemo-opuscar
- Gallery: https://lemomo-ai.github.io/lemo-opuscar/
- Purpose: Agent-assisted, code-driven film/video production using reusable visual styles and production workflows.
- Potential project use: A future production pipeline for paid video and creative orders.
- Important constraints: Requires a compatible coding agent and a local/runtime toolchain including Node.js, FFmpeg, and Python. Do not assume it can run directly inside the current Next.js web app.
- License caution: The upstream LICENSE is mixed. Code is MIT; docs and prompts are CC BY-NC 4.0, while specified project films and images are CC BY 4.0 subject to third-party material exclusions. A separate commercial permission applies to some documentation use. Review the exact assets, prompts, fonts, audio, footage, and third-party rights before commercial reuse.
- Evaluation: High priority for a sandboxed video-production prototype; do not copy restricted documentation/prompts or third-party assets into commercial deliverables without checking terms.

## 3. Ponytail
- Repository: https://github.com/DietrichGebert/ponytail
- Purpose: A skill/instruction layer for coding agents focused on concise implementation, code review, tests, security, and maintainability.
- Potential project use: Improve coding-agent work on AI Creative Earnings and reduce unnecessary code and review effort.
- Important constraints: Upstream benchmark improvements are project-reported results and must be independently reproduced against this repository before treating them as established.
- License stated by upstream README: MIT.
- Evaluation: High priority for a controlled trial on a separate branch. Compare task completion, test coverage, regressions, token/cost use, and review findings against the current workflow.

## 4. Agent Reach
- Repository: https://github.com/Panniantong/Agent-Reach
- Purpose: Gives agents search/read access to sources such as GitHub, YouTube, Reddit, LinkedIn, and other supported channels through channel-specific tools.
- Potential project use: Research and discovery support for opportunity sourcing, platform verification, and public documentation.
- Important constraints: Some channels are experimental or require login/API keys. The README describes a dedicated browser and copying an existing site's browser session for some authenticated sources; this creates account/session risk. Use a separate low-privilege account where possible, never expose session cookies or secrets to the app, and respect each platform's terms and rate limits. Its documented core behavior is read-only; do not assume it can submit applications or perform user actions.
- License stated by upstream README: MIT.
- Evaluation: High priority for a read-only research proof-of-concept, preferably isolated from production credentials and user accounts.

## 5. NVIDIA SkillSpector
- Repository: https://github.com/NVIDIA/SkillSpector
- Purpose: Security scanner for AI-agent skills, with static analysis and optional LLM semantic analysis.
- Potential project use: Scan third-party skills and agent extensions before allowing them into the assistant/tooling environment.
- Upstream README describes 71 vulnerability patterns across 17 categories, multiple input formats, risk scoring, and terminal/JSON/Markdown/SARIF reports.
- Important constraints: Requires Python 3.12 or 3.13 for the documented prebuilt YARA wheels on supported platforms; some analyses and live vulnerability lookups may require network access or an LLM key. Scanner results reduce risk but do not prove a skill is safe.
- License stated by upstream README: Apache-2.0.
- Evaluation: Highest priority as a security gate before installing or enabling external agent skills.

## Recommended evaluation order
1. NVIDIA SkillSpector — establish a security gate before adding third-party skills.
2. FreeLLMAPI — test whether it can safely and economically power assistant model calls.
3. Ponytail — trial on a non-production development branch.
4. Agent Reach — test read-only opportunity research with isolated credentials.
5. Lemo-Opuscar — prototype video production in a separate sandbox and validate commercial asset rights.

## Implementation rules
- Do not install or execute any of these automatically as part of this record.
- Do not add them to the paid-opportunity marketplace.
- Do not connect them to production secrets, wallets, or personal social accounts during evaluation.
- Prefer free/self-hosted options; no paid plan, credit purchase, or subscription without explicit user approval.
- Test on a feature branch or isolated environment first. Production deployment and merging require separate approval.
- Record versions, setup requirements, license review, test results, security findings, and actual costs before deciding whether to integrate.

## Source links
- https://github.com/tashfeenahmed/freellmapi
- https://github.com/lemomo-ai/lemo-opuscar
- https://lemomo-ai.github.io/lemo-opuscar/
- https://github.com/DietrichGebert/ponytail
- https://github.com/Panniantong/Agent-Reach
- https://github.com/NVIDIA/SkillSpector
