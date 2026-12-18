# Obscura browser-job contract v1

This change adds a pure validation boundary for a future isolated Obscura runner. It does not trigger GitHub Actions, execute a browser, access Supabase, or change the assistant queue.

## Contract

A v1 job contains only a version and kind, UUID jobId and ownerId, explicit consent, one HTTPS targetUrl on an exact allowlisted host, and read-only operations: navigate, snapshot, extract_links, extract_text.

Unknown fields are rejected so callers cannot smuggle credentials or broader action instructions into the worker contract.

## Network boundary

The URL validator rejects non-HTTPS URLs, URL credentials, nonstandard ports, non-allowlisted hosts, lookalike subdomains, localhost, private IP literals, and cloud metadata hosts. The redirect-chain validator applies the same checks to every supplied hop. The current allowlist is intentionally narrow: LaborX, CryptoTask, Superteam Earn, and Worqen public sites.

## Required protections before runtime integration

- Exact-host allowlisting is not a complete SSRF defense. The eventual runner must resolve DNS and reject private, loopback, link-local, multicast, reserved, and metadata IP ranges at connection time, defend against DNS rebinding, disable uncontrolled proxy inheritance, and re-check every redirect before following it.
- The caller must derive ownerId from the authenticated session and verify that the referenced assistant_jobs row belongs to that owner. Never trust a client-supplied owner ID.
- Consent must be stored and checked server-side for the exact job. A boolean supplied by an untrusted caller is not proof of consent.
- The worker must use a server-only credential, bounded time/resources, idempotency, replay-resistant result delivery, audit logging, and a review_required result state.
- This contract does not make the runner callable by the app. No GitHub Actions credential or trigger endpoint is introduced here.
- CAPTCHA, authentication, KYC, account creation, applications, form submission, messaging, uploads, wallet operations, and financial actions remain prohibited.

## Tests

Run npm test to execute the Node test suite, including URL, redirect, consent, identifier, unknown-field, and operation allowlist cases.
