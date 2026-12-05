# External tooling review — 2026-12-05

This document records the review of five external repositories suggested for AI Creative Earnings. **Recording a tool here does not mean it is installed, enabled, trusted for production, or connected to this application.** No dependency, credential, workflow, deployment, or runtime configuration was changed as part of this review.

## Decision summary

| Tool | Intended value | Decision | Current status |
|---|---|---|---|
| [T3 Code](https://github.com/pingdotgg/t3code) | Remote control plane for coding agents; desktop/web/mobile clients and Git worktrees | Evaluate as an optional development workstation, especially for phone-based supervision | Documentation only; not installed or connected |
| [DSH Our Free Model](https://github.com/Ebony-Vinyl/dsh-our-free-model) | DeepSeek Harness plugin with keyless/free model lanes, provider routing, local OpenAI-compatible gateway and usage dashboard | Do not connect to production or sensitive project data yet; perform a privacy, provider, licensing and sandbox review first | Documentation only; not installed or tested |
| [Cloudflare Security Audit Skill](https://github.com/cloudflare/security-audit-skill) | Structured multi-stage source-code security audit with independent finding validation | High-priority candidate for a controlled security audit | Documentation only; not installed or run |
| [Impeccable](https://github.com/pbakaus/impeccable) | Front-end design critique, polish, accessibility/responsive audit and design-system guidance | First design-quality candidate to evaluate against the existing app and approved visual reference | Documentation only; not installed or run |
| [Hallmark](https://github.com/Nutlope/hallmark) | Design skill with 50 themes, browser-rendered checks, redesign/audit commands and preservation checks | Secondary design review; compare with Impeccable before choosing one workflow | Documentation only; not installed or run |

## Individual findings and safeguards

### 1. T3 Code

- Open-source control plane for coding agents running on a user's own machine.
- README lists Claude Code, Codex, OpenCode and other supported agents, with desktop, web and phone clients.
- Provides remote access, per-thread Git worktrees, diff review, commits, pushes and pull-request creation.
- The project states that it does not resell model tokens; it controls agents for which the user already has access.
- MIT source license. The upstream project separately restricts use of its name, logos, icons and trade dress in forks or redistributed products.
- **Potential fit:** a development-control surface for working on this repository from a phone. It is not an earning-task orchestrator and does not replace the app's five-stage opportunity pipeline.
- **Safeguards before trial:** use a dedicated development machine, keep remote access private (prefer a trusted private network such as Tailscale), inspect permission modes, review each command/diff, and do not expose an unauthenticated agent server to the public internet. Do not put production secrets into agent prompts or worktrees.

### 2. DSH Our Free Model

- A plugin for DeepSeek Harness (DSH), not a general drop-in package for this Next.js application.
- Offers keyless model lanes through upstream gateways, account channels, configured API providers, fallback chains, a local OpenAI-compatible gateway, and a local usage dashboard.
- The repository's privacy/network document says that an EAC request body, including prompts, context, tool results and images, is visible to the EAC gateway before forwarding. Other model lanes send requests to their selected provider/gateway. Proxies, extensions and fallback routes may add further network intermediaries.
- Its own documentation distinguishes source inspection from packet capture and says that the gateway operator's retention policy is not established by the source review.
- A free lane is not a guarantee of unlimited capacity, availability, privacy, or commercial-use rights.
- **Potential fit:** a later isolated experiment for reducing development-model costs, only if the actual provider route and data handling are acceptable.
- **Safeguards before trial:** never route user records, credentials, private keys, wallet recovery phrases, KYC documents, production database contents or private client material through an unreviewed free gateway. Use synthetic/public test data, an isolated environment and strict egress controls. Verify upstream release integrity and install only from the exact repository/package documented by its maintainers; the README warns that a similarly named third-party npm package is modified and is not equivalent to this repository. Confirm provider terms, retention, rate limits, model availability, licensing and country access before use.

### 3. Cloudflare Security Audit Skill

- A coding-agent skill for structured security review of a repository.
- Workflow includes architecture and trust-boundary reconnaissance, coverage-led hunting, independent candidate validation, structured findings, independent record verification and target-neutral reporting.
- Distinguishes confirmed issues, unresolved leads and rejected candidates instead of treating every hardening suggestion as a vulnerability.
- Requires a coding agent with tool use and parallel sub-agents, Node.js for validators, and an OS-enforced sandbox for target-controlled builds/tests/processes. The documented sandbox must disable external networking, use a sanitized allowlisted environment, enforce resource limits and restrict writes. Without those controls, unresolved leads should remain unvalidated rather than executing target code unsafely.
- **Potential fit:** audit authentication/session handling, Supabase RLS and ownership boundaries, API authorization, assistant-job consent gates, secrets handling, CI/release supply chain, and data isolation.
- **Safeguards:** run against a clean checkout in an isolated environment; do not provide production secrets; do not let the audit agent deploy, alter production data, or run untrusted target code outside the required sandbox. Review every confirmed finding before changing code.

### 4. Impeccable

- Design-focused skill and CLI for coding agents.
- Includes commands for critique, audit, polish, layout, typesetting, responsive adaptation, accessibility, performance, error states and visual refinement.
- Includes a deterministic detector with 62 rules and can scan source files or rendered pages. Some visual checks require a running local page/browser.
- Live mode can select a page element and cycle through variants, but applies edits to a local checkout; upstream documentation warns against injecting it into a deployed site or weakening production CSP.
- **Potential fit:** review the existing AI Creative Earnings navigation and visual hierarchy against the approved reference, including mobile layout, typography, spacing, accessibility and interaction feedback. Preserve the approved 3D drawer/navigation concept; do not replace it with an unrelated template.
- **Safeguards:** work on a branch, record screenshots before changes, constrain the target to the relevant navigation/components, preserve existing behavior and run tests/build after changes. No production edit or deployment without review.

### 5. Hallmark

- Design skill for Claude Code, Codex, Cursor and OpenCode.
- README describes 50 visual themes, custom design direction, URL/dev-server/app capture, browser checks at eight widths, and redesign/audit commands.
- Its redesign workflow records links, fields, handlers and headings before changes and checks that they remain present afterward.
- Includes floor-level gates for contrast, keyboard focus, reduced motion, invented facts and broken mobile layouts; it also uses a fresh-context reviewer.
- README lists MIT licensing for the project and separately describes photo-library attribution/licensing obligations for any photos used.
- **Potential fit:** a second opinion for visual direction and a preservation-focused redesign check after the reference layout is agreed.
- **Safeguards:** do not select a theme blindly. The existing product's approved reference and 3D navigation requirements take precedence. If used, work on a branch, preserve content and wiring, verify photo licenses/attribution, and run the browser checks where available.

## Recommended evaluation order

1. **Impeccable:** run a focused critique of the existing navigation and one representative mobile screen. Capture a baseline first. No broad redesign.
2. **Cloudflare Security Audit:** perform a controlled audit of the repository's security boundaries using the required sandbox. Produce findings only; no automatic remediation or deployment.
3. **Hallmark:** compare its audit/preservation checks with the Impeccable findings. Adopt it only if it adds distinct value without introducing a conflicting design system.
4. **T3 Code:** assess whether its private remote-control model can safely improve development from a phone. It is optional and separate from the deployed earning app.
5. **DSH Our Free Model:** defer until privacy, gateway, provider terms and isolation have been independently checked. Never use it as a shortcut for sending production or personal data to a free model endpoint.

## Acceptance criteria for any future adoption

- Pin an exact upstream release or commit and verify its license and integrity.
- Review install scripts, dependencies, hooks, network destinations, credential access and update behavior.
- Use a dedicated branch and isolated test environment.
- Do not add secrets, user data, KYC documents or wallet credentials to prompts, logs or test fixtures.
- No paid API usage, subscriptions, provider signups, public publishing, production deployment or changes to production data without the owner's explicit approval.
- Keep the existing app's eligibility, consent, privacy and human-approval safeguards intact.
- Record the exact version, installation method, tests and rollback steps before calling a tool adopted.

## Upstream references

- https://github.com/pingdotgg/t3code
- https://github.com/Ebony-Vinyl/dsh-our-free-model
- https://github.com/cloudflare/security-audit-skill
- https://github.com/pbakaus/impeccable
- https://github.com/Nutlope/hallmark

## Status

**Review saved; tools not installed.** This is a repository decision record, not evidence that any tool has run against AI Creative Earnings.
