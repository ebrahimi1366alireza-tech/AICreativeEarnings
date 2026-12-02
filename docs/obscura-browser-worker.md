# Obscura as an isolated, on-demand browser worker

## Decision

Obscura must not run inside the Next.js/Vercel request runtime or the Supabase Edge Function. The current app worker is a Deno Edge Function and has no supported place to launch and supervise a native Linux browser binary. Installing the browser there would also couple browser failures and resource use to the durable assistant-job worker.

The first no-hosting-cost experiment is therefore an **ephemeral GitHub Actions runner** on this public repository. The runner starts only when manually dispatched, downloads the pinned Obscura v0.2.7 Linux x86_64 binary, runs the existing read-only MCP smoke test, and is destroyed when the job ends. It is not an always-on browser service and does not add an application runtime dependency.

## What the on-demand runner currently does

- Initializes Obscura's MCP server and verifies the expected browser tools.
- Exercises safe text-field fill and link click on Selenium's public demo page. It never submits the form.
- Reads public pages and listing/detail pages from LaborX, CryptoTask, Superteam Earn, and Worqen.
- Collects visible text, links, headings, visible payment strings, interactive controls, form detection, network diagnostics, and console diagnostics.
- Does not sign in, create accounts, submit tasks, send messages, upload files, connect wallets, or bypass CAPTCHA/KYC/access controls.

## How to run it

1. Open the repository's **Actions** tab.
2. Select **Obscura on-demand browser worker**.
3. Choose branch `test/obscura-agent-browser-smoke`.
4. Select **Run workflow**.

No API key, Supabase secret, browser credential, or paid hosting is required for this smoke test. GitHub Actions usage is still subject to GitHub's current runner and usage policies.

## How it can later serve the app's assistants

The app's existing `assistant-jobs-worker` is a Supabase Edge Function. It currently runs deterministic assistant stages and optional advisory model reviews; it does not have a browser tool. The browser runner is deliberately separate.

A production bridge would need all of the following before enabling app-triggered browsing:

1. A server-only trigger credential (never exposed to the browser or mobile client).
2. A narrow job schema with allowlisted public domains and read-only actions.
3. A signed callback or polling mechanism to return the run result to the existing assistant queue.
4. Per-user authorization, explicit consent, rate limits, job timeouts, audit records, and SSRF protections on every navigation and redirect.
5. A clear human-review state. Browser output must not mark an opportunity eligible, submit an application, or claim that a payment route works.

The GitHub Actions workflow-dispatch API requires a credential with repository Actions permissions. No such credential is currently configured for the app, and this change does not create one or add a token to source code. Adding that bridge is a separate security-sensitive step and must not be faked with a public webhook or a client-side token.

## Cost and availability boundary

- No persistent server, VPS, container host, or paid browser subscription is provisioned.
- The runner exists only for a manually started workflow run; there is no cron schedule or background polling.
- GitHub controls runner availability, quotas, and retention. This is a zero-new-hosting-cost prototype, not a guarantee of unlimited free compute or always-on availability.

## Current limitations

- This runner is a capability test, not yet a browser tool callable by the five in-app assistants.
- Public page extraction does not verify Iranian passport acceptance, residence eligibility, KYC, payout support, fees, or task legitimacy.
- Page-level payment strings are observations only; they are not automatically attributed to each listing.
- Native Obscura rendering and automation are still evolving. Chrome remains the compatibility fallback.
