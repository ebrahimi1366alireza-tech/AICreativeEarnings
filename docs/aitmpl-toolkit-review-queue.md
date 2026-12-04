# aitmpl.com toolkit review queue

Source catalog: https://www.aitmpl.com/
Source repository: https://github.com/davila7/claude-code-templates

This file records the useful components identified during review. Only the
`creative-design/frontend-design` skill is applied to the current navigation
pass. The remaining items are intentionally queued for compatibility and
security review before installation. Do not install all components blindly.

## Saved for later review

| Component | Source | Intended use in AI Creative Earnings | Status |
|---|---|---|---|
| Senior Frontend skill | https://github.com/davila7/claude-code-templates/tree/main/cli-tool/components/skills/development/senior-frontend | Mobile-first UI review, keyboard/focus checks, empty/error/loading states, browser verification | Queued |
| Code Reviewer skill | https://www.aitmpl.com/ | Review pull requests and diffs before merge | Queued; identify exact component path before import |
| Vulnerability Scanner skill | https://www.aitmpl.com/ | Audit app, assistant pipeline, OAuth and wallet boundaries | Queued; inspect scripts and permissions first |
| Live Preview / browser checker | https://github.com/davila7/claude-code-templates/tree/main/cli-tool/components/skills/development/senior-frontend | Capture 375px and desktop screenshots, inspect overflow and focus order | Queued; check Playwright/browser availability in Codespaces |
| Supabase Remote Guard | https://www.aitmpl.com/ | Guard destructive operations against hosted Supabase | Queued; verify exact component, command scope and compatibility |
| Human Gate | https://www.aitmpl.com/ | Require explicit human approval for production deploys, wallet actions and destructive DB changes | Queued; do not install until approval semantics are verified |
| UI/UX Pro Max | https://www.aitmpl.com/ | Optional design research for future screens | Queued; avoid adding a second competing design system |
| Frontend Developer and UI/UX Designer agents | https://www.aitmpl.com/ | Delegate implementation and independent design critique | Queued; verify support in OpenCode and current agent runtime |

## Installation policy

1. Prefer free, open-source components and keep their source and license in this
   repository.
2. Verify the exact upstream file, license, dependencies, shell commands, network
   access and supported agent runtimes before importing.
3. Prefer portable Markdown skill instructions over Claude-only hooks or settings.
4. Never add secrets, private keys, wallet seed phrases, or production credentials
   to skill files or prompts.
5. Never allow an agent to deploy to production, merge a pull request, submit
   paid work, sign wallet messages, approve tokens, or transfer funds without
   explicit user approval.
6. Keep imported skills under `.github/skills/` for repository-visible,
   tool-agnostic instructions unless a runtime requires a separate adapter.
7. Re-run lint, tests and production build after any code-affecting installation.

## Current application

The frontend-design skill is stored at
`.github/skills/frontend-design/SKILL.md` with its upstream license. It guides
the current Persian 3D glass navigation refinement. The original component
source remains attributed to its upstream project.
