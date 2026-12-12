# Supervised cloud Chrome runtime

## Current architecture

A real Chrome process runs inside the private Vercel desktop sandbox. Automation connects over Chrome DevTools Protocol (CDP) on loopback only:

- Chrome's debugging endpoint must bind to `127.0.0.1`, never a public interface.
- The browser profile remains private to the sandbox and is never copied into Git, the app, or assistant checkpoints.
- The smoke test uses a synthetic `data:` page and verifies page load, typing, and clicking without signing into a service.
- This is a supervised runtime, not a background worker. It does not imply that the five assistants can independently control the browser yet.

## Non-disruptive health check

Run `npm run browser:health` to verify the private CDP version and page-list endpoints. It checks that the WebSocket address is loopback-only and reports the number of open page targets. It does not open or close tabs, attach to page sessions, or keep the desktop alive; the Vercel desktop session still has a provider-managed lifetime.

## Smoke test

With Chrome running and project dependencies installed:

```bash
npm run browser:smoke
```

The test opens and closes a temporary tab in the existing Chrome context. It does not visit external websites or access existing tabs.

## Safety boundary

Allowed without additional approval: opening public pages, reading public task/game instructions, inspecting visible progress, and local screenshots without secrets.

Stop for owner action: sign-in, OTP, CAPTCHA, KYC, identity documents, account recovery, accepting contracts, applying, messaging, publishing, submitting tasks, redeeming rewards, wallet connection, payments, or financial changes.

Never automate games or engagement when the platform prohibits automation. Never bypass geo/IP restrictions, sanctions, identity checks, rate limits, anti-bot controls, or platform terms. Do not persist passwords, cookies, browser profiles, tokens, or wallet secrets in source control.

This cloud Chrome session is separate from the user's personal Android Chrome profile. It cannot inherit phone cookies or authenticated tabs.
