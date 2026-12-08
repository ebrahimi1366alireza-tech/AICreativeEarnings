# Claude Code tools shortlist

**Reviewed:** 2026-12-08  
**Purpose:** Record the exact public GitHub projects matching the user's list: Task Observer, Claude Code setup, Headroom, Claude-Mem, and OmniRoute.  
**Status:** Research shortlist only. Nothing in this document is installed, enabled, or approved as a production dependency.

## 1. Task Observer

There are multiple unrelated projects with this name; do not treat them as interchangeable.

| Repository | What it does | License / state | Project fit |
|---|---|---|---|
| https://github.com/danielgruederich/task-observer | Claude Code plugin/mod that displays live background tasks, subagents, teammates, shells, Bash jobs and monitors in a side pane. | MIT; public. Requires Claude Code 2.1.311+ according to its README. | Best match if the user's intent is visibility into long-running coding-agent tasks. Evaluate in the cloud development environment; not an app runtime feature. |
| https://github.com/mkarami313/claude-task-observer | Small Python-standard-library skill/scripts for watching long-running commands and detecting loops. | MIT; repository archived 2026-11-10. | Reference only; avoid adopting archived code without a maintenance/security review. |
| https://github.com/Toessi/Taskobserver | Meta-skill that observes work sessions and proposes improvements to skills. | CC BY 4.0; public. | Different meaning of “observer”; potentially useful for improving agent procedures, not monitoring process status. |

**Recommendation:** Start with danielgruederich/task-observer if the requested feature is a live task pane. Keep the other two as distinct alternatives.

## 2. Claude Code setup

“Claude Code setup” is a category, not one unique repository. These exact-name candidates were found:

| Repository | What it provides | License / state | Project fit |
|---|---|---|---|
| https://github.com/stuartshields/claude-setup | Global Claude Code configuration: rules, hooks, agents, skills, settings and governance docs for ~/.claude. | Check upstream license and current files before reuse. | Useful reference for governance and reusable agent instructions; do not copy personal settings wholesale. |
| https://github.com/roadhero/claude-code-setup | Engineering setup with rules, many scoped subagents, safety hooks, skills and repo scaffolding. | MIT; public. | Potentially useful selectively, but much of its stack is opinionated and some compute/Android/iOS pieces may be irrelevant. |
| https://github.com/dtsong/my-claude-setup | Portable Claude Code configuration with agents, skills, deliberation modes and lifecycle hooks; installer supports presets. | Check upstream license and current state before reuse. | Candidate for selective skills/hooks only; inspect installer and symlink behavior first. |

**Recommendation:** Treat these as setup references, not dependencies. Extract only individually reviewed rules, hooks or skills that fit our OpenCode/GitHub Actions workflow.

## 3. Headroom

- Repository: https://github.com/headroomlabs-ai/headroom
- License: Apache-2.0.
- Purpose: Local compression of tool outputs, logs, files and RAG chunks; provides Python/TypeScript library, proxy and MCP tools.
- Claude Code integration: documented MCP registration (headroom mcp install) and proxy/wrapper (headroom wrap claude).
- Potential value: reduce repeated/large tool-output context and improve context efficiency for coding agents.
- Caveats: compression savings depend on workload; preserve/retrieve originals when needed; proxy must remain running for proxy mode. This is developer-agent infrastructure, not a user-facing AI Creative Earnings feature.
- Decision: **High-priority isolated evaluation candidate**, but do not put in production runtime or alter the current Gemini assistant pipeline before benchmarking and checking operational fit.

## 4. Claude-Mem

- Repository: https://github.com/thedotmack/claude-mem
- License: Apache-2.0 (re-check current upstream license before adoption).
- Purpose: persistent coding-agent memory; records session observations and injects relevant context into later sessions. Upstream docs describe support for Claude Code, Codex, Cursor, OpenCode and other agents.
- Potential value: preserve durable development decisions and reduce repeated explanations across coding sessions.
- Risks: session/tool observations may contain sensitive project details; review local storage, retention, optional cloud sync/analytics, redaction, and deletion controls before use.
- Decision: **Medium-priority isolated evaluation**. Do not connect it to user opportunity data, credentials, KYC material, wallet information, or production user memory. Existing project documentation and Git history remain the source of truth.

## 5. OmniRoute

- Repository: https://github.com/cheaper-inference/OmniRoute
- Existing review: [omniroute.md](omniroute.md)
- Existing decision: candidate for isolated evaluation as a multi-provider model gateway; not approved as a production dependency.
- Potential value: provider routing, fallback and model-cost control.
- Decision: Keep the existing decision. Do not replace the current Gemini setup until a separate benchmark, reliability test, privacy review and cost comparison are complete.

## Suggested evaluation order

1. **Headroom** — benchmark context/token reduction on our actual test and tool logs.
2. **Task Observer (danielgruederich)** — check compatibility with the available Claude Code environment and whether it improves visibility into parallel work.
3. **OmniRoute** — evaluate fallback and provider routing separately from the current Gemini path.
4. **Claude-Mem** — privacy/retention review before any trial.
5. **Claude Code setup repositories** — cherry-pick individual safe rules/hooks/skills only; avoid wholesale installation.

## Non-negotiable project constraints

- This shortlist must not delay the current notification work, APK completion, or the first-income workflow.
- No tool is considered installed or working merely because its repository is listed.
- Never put API keys, passwords, OAuth tokens, cookies, OTPs, seed phrases, identity documents, or KYC files into agent memory, prompts, logs, or source control.
- Pin versions and inspect install scripts, dependencies, permissions, telemetry, licenses and update activity before any adoption.
- Do not add these developer tools to the Android APK or production app bundle unless a concrete user-facing need is demonstrated.
