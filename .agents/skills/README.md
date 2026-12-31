# Reviewed agent skills

These skills are project-scoped under `.agents/skills/` and are intended for OpenCode and compatible agents that read the Agent Skills directory. They are guidance and helper resources, not production runtime dependencies.

| Skill | Upstream | Intended use |
|---|---|---|
| `supabase` | https://github.com/supabase/agent-skills | Supabase Auth, RLS, Edge Functions, storage, realtime, SSR and troubleshooting |
| `supabase-postgres-best-practices` | https://github.com/supabase/agent-skills | Postgres schema, migrations, RLS, indexes, queues and query performance |
| `vercel-react-best-practices` | https://github.com/vercel-labs/agent-skills | React / Next.js performance and rendering practices |
| `webapp-testing` | https://github.com/github/awesome-copilot | Playwright-based browser testing guidance and helper |
| `supply-chain-risk-auditor` | https://github.com/trailofbits/skills/tree/main/plugins/supply-chain-risk-auditor | Dependency supply-chain assessment for npm, PyPI and Go |

## Safety and usage boundaries

- Skills do not receive secrets by default and must never print environment variables, tokens, cookies, or private keys.
- Do not run a skill's scripts automatically. Review the exact command and target first.
- The supply-chain auditor uses Python standard-library scripts and makes outbound requests to package registries, OSV and GitHub metadata; it does not install project dependencies or read dependency source. It may invoke `gh` for authenticated GitHub metadata and `pip-audit` when Python requirements are present; neither tool is installed automatically. Run it only as an explicit audit task and store reports outside the repository unless requested.
- Browser testing must use a local/test environment and synthetic accounts. Do not run destructive actions or real payments.
- Supabase guidance does not authorize schema changes, migrations, production writes, or policy changes without separate approval.
- These files do not install Playwright, Python, uv, or any runtime package. Missing prerequisites must be reported rather than silently added.
- Upstream content is retained with attribution. Trail of Bits source is under CC BY-SA 4.0; its license text is in `supply-chain-risk-auditor/UPSTREAM-LICENSE.txt`. Review upstream license terms before redistributing these files outside this project.
