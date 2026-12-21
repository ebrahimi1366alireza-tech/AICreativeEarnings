# OpenHands and OpenCode: safe collaboration setup

## Current repository state

- OpenCode CLI is installed by the shared Dev Container post-create command.
- No OpenHands runtime, Agent Canvas service, OpenHands Cloud session, or OpenHands-to-GitHub automation is configured by this repository.
- A root-level `AGENTS.md` now provides shared project, cost, privacy, safety, and handoff rules for OpenCode and OpenHands-compatible agents. This is instruction scaffolding, not proof that OpenHands is installed or running.
- OpenCode also has two read-only subagents under `.opencode/agents/`: a security/correctness reviewer and a test-evidence auditor. Both use default-deny permissions and allow only read and glob. Environment files, secret/credential/private/key directories, and common private-key file extensions are explicitly denied; shell, edits, grep, MCP tools, web tools, and nested agents remain blocked.
- The five in-app assistants are a separate deterministic task pipeline. They are not OpenHands agents and must not be conflated with the coding-agent workspace.
- OpenHands' legacy CLI is marked no longer actively maintained. Use the maintained Agent Canvas product for a new setup.

## Recommended architecture

Keep the three roles distinct:

1. **ChatGPT**: task decomposition, code review, safety review, test evidence review, and PR acceptance.
2. **OpenHands Agent Canvas**: optional agent workspace/control plane for isolated coding tasks and task history.
3. **OpenCode**: coding agent used inside the development workspace. Agent Canvas supports third-party ACP-compatible agents including OpenCode.

Agent Canvas can run OpenCode as an ACP agent, but this requires a local or self-hosted Agent Server backend. OpenHands Cloud currently lists Claude Code, Codex, and Gemini CLI for ACP and does not expose OpenCode there. For the desired OpenHands + OpenCode pairing, use a local/self-hosted backend rather than assuming the hosted Cloud backend can launch OpenCode.

Use GitHub as the handoff boundary: each coding task gets a scoped issue, a dedicated branch, a small PR, exact-head CI, and a human-reviewed merge. Do not let an agent merge to `main`, deploy production, alter Supabase production state, or handle credentials.

## Installation requirements and isolation

The current Agent Canvas quickstart requires Node.js 24 or later and npm. The Docker-sandbox path additionally requires Docker Engine/Desktop. Agent Canvas can also run without a sandbox, but its official documentation warns that the agent server then has full access to the host filesystem.

For this repository, prefer a separate, disposable development workspace with a Docker sandbox. Mount only a clone/worktree of this repository. Do not mount home directories, browser profiles, credential stores, wallet files, or production secret files. Keep any forwarded UI port private and bound to localhost unless an authenticated reverse proxy has been reviewed.

Do not add Agent Canvas to the production Next.js runtime or the Android APK. Do not silently change the existing Dev Container's Node version or install a second agent in its post-create hook: that could change the working OpenCode environment and Codespaces resource use. Prepare it as an optional separate workspace first.

## Model and cost controls

- OpenHands is open source; model inference and hosted sandboxes are not automatically free.
- Before configuring a model provider, verify the actual free-tier quota and usage limits. Never assume that a model name means free usage. For OpenCode ACP, the official Agent Canvas default command is `npx -y opencode-ai acp`; the selected backend launches that CLI and must have the provider login or API credentials available in its own environment. Do not copy credentials into the repository or assume a host login is available inside a container.
- Do not paste paid API keys, OAuth tokens, passwords, OTPs, wallet seed phrases, or private keys into agent prompts, repository files, or logs.
- No paid model, hosted sandbox, cloud VM, subscription, or API overage without explicit owner approval.
- Keep agent confirmation enabled. Never use `--always-approve`, `--yolo`, or equivalent unrestricted execution mode for this project.

## First safe integration test

1. Create a separate development workspace from the current `main` commit.
2. Start Agent Canvas against a local/self-hosted backend with a Docker sandbox and mount only that workspace. Confirm Docker is available before choosing this path.
3. Configure a provider only after its cost and quota have been verified.
4. In Agent Canvas, select OpenCode as the ACP agent (default command: `npx -y opencode-ai acp`). This option is documented for local/self-hosted backends; do not expect it to appear on OpenHands Cloud.
5. Assign a read-only task first: inspect the assistant pipeline and produce a findings report without editing files.
6. Next, assign a test-only change on a disposable branch. Require CI and review the diff before any merge.
7. Confirm that the agent cannot access production secrets, browser sessions, user data, or deployment credentials.

## Current acceptance status

| Item | Status |
|---|---|
| OpenCode CLI in shared Dev Container | Configured in repository |
| OpenHands Agent Canvas installed | Not verified |
| OpenHands workspace authenticated to GitHub | Not configured/verified |
| Docker-isolated workspace for this repository | Not configured/verified |
| OpenCode connected to Agent Canvas through ACP | Not configured/verified |
| Model provider and zero-cost quota verified for OpenHands | Not configured/verified |
| Safe read-only collaboration test | Not run |

This document is an integration plan, not a claim that OpenHands has been installed or connected. The current supported work remains in the existing GitHub/Codespaces/OpenCode path until the separate Agent Canvas workspace is verified.

## Official references

- OpenHands product overview: https://docs.openhands.dev/overview/introduction
- Agent Canvas overview: https://docs.openhands.dev/openhands/usage/agent-canvas/overview
- OpenHands source and current quickstart: https://github.com/OpenHands/OpenHands
- Legacy OpenHands CLI status: https://github.com/OpenHands/OpenHands-CLI
