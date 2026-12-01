# Agent Skills Registry

This document records the project-scoped skill discovery workflow and the skills reviewed for AI Creative Earnings.

## Find Skills discovery workflow

**Status:** Prepared in PR #83; not yet merged into the default branch.

- Skill path: `.agents/skills/find-skills/SKILL.md`
- Purpose: discover relevant agent skills from skills.sh and GitHub, inspect their source and supporting scripts, and assess publisher reputation, usage signals, permissions, and supply-chain risk before adoption.
- Installation policy: project-scoped only; no global installation. Do not install or execute a skill automatically. Require explicit user approval for each selected skill.
- Safety rules: inspect the complete skill instructions and scripts; do not expose secrets or credentials; do not run opaque install scripts; do not auto-update skills; do not merge or deploy without explicit approval.
- CLI use: `npx skills` is intended for on-demand discovery/installation only and is not added as a production dependency.

## Reviewed skills selected for the project

**Status:** Added to the project-scoped `.agents/skills/` directory in PR #84; PR remains open/draft and these skills are not yet active on the default branch.

| Skill | Upstream source | Intended use |
|---|---|---|
| `supabase` | [supabase/agent-skills](https://github.com/supabase/agent-skills) | Supabase platform guidance, implementation and operational workflows |
| `supabase-postgres-best-practices` | [supabase/agent-skills](https://github.com/supabase/agent-skills) | PostgreSQL schema, query, security and performance practices |
| `vercel-react-best-practices` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | React and Next.js implementation and performance guidance |
| `webapp-testing` | [github/awesome-copilot](https://github.com/github/awesome-copilot) | Web application testing guidance, including browser automation with Playwright |
| `supply-chain-risk-auditor` | [trailofbits/skills](https://github.com/trailofbits/skills) | Review dependencies, install steps and software supply-chain risks |

## Adoption and safety notes

- All selected skills are stored under `.agents/skills/` so their scope is this repository, not the user's whole device or account.
- Review the upstream license and attribution before changing or redistributing a skill. The Trail of Bits skill includes its upstream CC BY-SA 4.0 license file in the PR.
- The webapp-testing setup was adjusted so installing additional packages is not silently authorized by the skill.
- The supply-chain auditor may use network access and optional tools such as `gh` or `pip-audit`; inspect and explicitly approve any such execution.
- A skill is guidance, not proof that a feature works. Validate code changes with CI and tests.
- No paid model inference, paid service, automatic deployment, or PR merge is authorized by this registry.

## Related pull requests

- [PR #83: Add project-scoped Find Skills discovery capability](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/83)
- [PR #84: Install reviewed project-scoped agent skills](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/84)

## Next review

After the PRs are validated and merged with the user's approval, verify that each skill is discoverable by the intended coding agent in the repository environment. Re-check upstream changes before any future update; do not auto-update.
