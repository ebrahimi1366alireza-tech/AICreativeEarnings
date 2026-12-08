# Context7 developer documentation

Reviewed: 2026-12-08

## Decision

Use Context7 during development to retrieve current, version-specific documentation and examples before changing framework or SDK APIs. It is a developer-time aid only; it is not a production dependency and does not replace Gemini or the five opportunity assistants.

Installed versions in this repository (from `package.json`):
- Next.js 15.5.29
- React / React DOM 19.2.1
- Supabase client and Edge Functions: verify exact installed package versions in the lockfile before querying or changing their APIs
- Capacitor 8.4.3
- React Three Fiber 9.4.x and Three.js 0.180.0

## VS Code / GitHub Copilot

Preferred setup: install **Context7 MCP Server** (`Upstash.context7-mcp`) from the Visual Studio Marketplace. It requires VS Code 1.101 or later and automatically registers the hosted Context7 MCP server at `https://mcp.context7.com/mcp`. In VS Code, run **MCP: List Servers** and confirm that Context7 is listed. Use Copilot Chat in Agent mode and ask library questions with `use context7`.

This repository also contains `.vscode/mcp.json` as a manual remote-server configuration for compatible MCP clients. Choose either the extension's automatic registration or the manual entry in a client that supports this file; do not add a second server entry if the extension already registered Context7.

The API key is optional for basic access. If higher rate limits are needed, configure it through the editor's secret/settings mechanism only. Never commit API keys.

## CLI alternative

The official Context7 CLI setup command is:

```bash
npx ctx7@latest setup
```

Run this interactively in the developer's own environment. Complete any OAuth sign-in in the browser. Do not run interactive authentication in CI or commit generated credentials.

## Usage rules

1. Resolve the exact library and version before querying documentation; never guess a Context7 library ID.
2. Query the APIs actually installed in `package.json` and the lockfile; do not copy examples for newer major versions.
3. Verify security-sensitive Supabase Auth/RLS and Next.js server-side behavior against current official docs.
4. Keep Context7 optional: builds and runtime must work if it is unavailable.
5. Do not send secrets, user data, private keys, OTPs, identity documents, or production database contents to documentation tools.

## Verification

- [ ] Context7 extension installed in the developer's VS Code (or manual MCP config enabled in another compatible client).
- [ ] **MCP: List Servers** shows Context7 running.
- [ ] A Copilot Agent Mode request using `use context7` returns library documentation.

The repository configuration and instructions are committed, but the final three client-side checks require the developer's VS Code session and cannot be truthfully marked complete from GitHub alone.

Official installation guide: https://context7.com/docs/installation
VS Code extension: https://marketplace.visualstudio.com/items?itemName=Upstash.context7-mcp
Hosted MCP endpoint: https://mcp.context7.com/mcp
