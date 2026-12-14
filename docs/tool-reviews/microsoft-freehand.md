# Microsoft FreeHand review

**Status:** reviewed; documentation-only candidate. Not installed, connected, or tested in this repository. Do not replace the current primary coding workflow on the strength of vendor benchmarks alone.

## Official project

- Repository: https://github.com/microsoft/FreeHand
- License: MIT.
- Project maturity: alpha (as stated by the upstream project).
- Runtime: Python 3.10+; CLI and browser UI; desktop beta for macOS/Linux. Linux is supported under WSL2. Native Windows support is listed as coming soon.
- Model/provider options described upstream include ChatGPT Plus/Pro sign-in, OpenAI, Anthropic, OpenAI-compatible APIs/gateways, Gemini through an OpenAI-compatible provider, Azure, Bedrock, Vertex, and experimental GitHub Copilot support. Verify current support and account terms before configuring a provider.
- The design is intentionally minimal: one Bash tool and a short runtime prompt. The model chooses commands, workflow, and context-management strategy rather than relying on a large preset tool suite.

## Claimed performance

The upstream README reports benchmark wins against several coding harnesses, including Claude Code, and publishes figures such as Terminal-Bench 4 at 61.9% versus 54.9% for Claude Code with Claude Opus 5.5, plus lower reported cost. These are vendor-published results, not an independent reproduction. Treat them as a reason to run a controlled local comparison, not proof that FreeHand is generally better.

The upstream project also cautions that this autonomous design depends heavily on model capability; its own README indicates that first-party harnesses can perform better with lower-tier models.

## Security and operational risks

- **No built-in sandbox and no approval prompt:** shell commands run with the user's permissions and may access project files, network, environment variables, credentials, and SSH material.
- A pre-command hook can reject commands, but it is not a sandbox.
- Prompt injection can influence the model's shell actions. Running in a container or VM reduces host exposure but does not eliminate risks to mounted project data or network-accessible secrets.
- Do not expose personal credentials, wallet secrets, KYC documents, production secrets, or privileged host mounts to an experimental session.
- Use only a disposable, isolated environment with least-privilege credentials for any trial. No paid provider or API usage without explicit cost approval.

## Recommendation for AICreativeEarnings

1. Keep the existing coding workflow as primary for now.
2. Add FreeHand to the experimental tool-review catalogue only.
3. If tested later, compare it with Claude Code on the same bounded repository task and record correctness, tests, regressions, runtime, token/API cost, and recovery behavior.
4. Do not grant it autonomous access to production secrets, Supabase, deployment credentials, financial actions, account onboarding, or user data.
5. Do not install or connect it automatically. This review does not establish that FreeHand is suitable as the five-stage assistant pipeline or an income/opportunity discovery engine.

## Official references

- https://github.com/microsoft/FreeHand
- https://github.com/microsoft/FreeHand/blob/main/docs/security.md
- https://github.com/microsoft/FreeHand/blob/main/docs/container.md
- https://github.com/microsoft/FreeHand/blob/main/CHANGELOG.md
