# Context7 developer documentation

Reviewed: 2026-12-08

## Decision

Use Context7 during development to retrieve current, version-specific documentation and examples before making changes that depend on framework or SDK APIs. This is a developer-time aid only; it is not a production dependency and does not replace Gemini or the five opportunity assistants.

Priority libraries for this repository:
- Next.js 15
- React 19
- Supabase JavaScript client, Auth, Database, and Edge Functions
- Capacitor 8
- React Three Fiber 9 / Three.js 0.180

## VS Code / GitHub Copilot MCP configuration

The repository includes `.vscode/mcp.json` with the hosted Context7 HTTP MCP endpoint. Open the repository in a VS Code-compatible client with MCP support and enable the Context7 server. A Context7 API key is optional for basic access; add one only through the client's secret/environment mechanism if higher rate limits are needed. Never commit API keys.

When implementing or debugging framework/library code, ask the coding agent to use Context7 and specify the installed major/minor version. Prefer the official library ID when known, for example:
- `/vercel/next.js`
- `/facebook/react`
- `/supabase/supabase`
- `/capacitor-community` only when the package's official docs identify that exact library; otherwise resolve the package ID first.

## CLI + Skills alternative

The official Context7 CLI setup is:

```bash
npx ctx7 setup
```

The CLI requires Node.js 22.13 or newer and offers CLI+Skills or MCP setup. Use the interactive setup in the developer's own environment so OAuth/API-key authentication is handled by the user. Do not run an interactive login in CI or commit generated credentials.

## Usage rules

1. Resolve the exact library and version before querying documentation.
2. Use official docs for the APIs actually installed in `package.json`; do not copy examples for newer major versions.
3. Verify security-sensitive Supabase Auth/RLS and Next.js server-side behavior against official docs.
4. Keep Context7 optional: builds and runtime must work if it is unavailable.
5. Do not send secrets, user data, private keys, OTPs, identity documents, or production database contents to documentation tools.

Official project: https://github.com/upstash/context7
Hosted MCP endpoint: https://mcp.context7.com/mcp
