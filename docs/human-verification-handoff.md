# Human verification handoff

This feature stores only task metadata. Never send/store passwords, OTPs, passport scans, face images, biometric templates, recovery codes, KYC documents, or provider session tokens.

## Flow
- Phone-number verification is stored as its own `phone_verification` action type; it is separate from passport, face/liveness, and KYC identity/address steps.
- Authenticated assistant/backend creates a `human_verification_handoffs` row using the authenticated user's identity. The browser UI lists pending tasks from `/api/verification-handoffs`.
- The user opens the official HTTPS provider URL from the app. On Android the Capacitor Browser plugin opens the system browser/custom tab.
- If the provider supports an app redirect, configure its approved return URL to `aicreativeearnings://verification-handoff/<handoff-id>` (or the HTTPS app URL `https://ai-creative-earnings.vercel.app/?verification_handoff=<handoff-id>` where supported). Android registers the custom URI and Capacitor App forwards it to the handoff panel. Provider support and provider-side allowlisting are still required; the app cannot force an arbitrary third-party site to redirect.
- If redirect is unavailable, the task remains in the app. When Android notifications are permitted, tapping the local notification returns to the app, focuses the task, and attempts to open its official HTTPS provider URL in the Android browser. The user can also open the provider from the in-app task card.
- Browser notification fallback requires user permission. If notifications are denied, the in-app task list remains the fallback.
- The handoff panel includes an explicit notification-permission setup button, so the user can grant Android/browser permission before a checkpoint arrives. Background polling never triggers the OS permission prompt; without permission, tasks remain visible in-app.
- “I completed this step” records only a user assertion. It must never set `verified`; a provider callback or trusted server-side evidence is required for that state.

## Deployment requirements / limitations
- Apply migration `202612080001_human_verification_handoffs.sql` to the linked Supabase project before enabling this panel in production.
- The current APK workflow generates the Android project during CI and injects the custom callback intent filter. The Capacitor App listener routes a valid handoff UUID back into the app. Confirm notification permission and callback behavior on a physical device before claiming device-level verification.
- This first slice provides authenticated persistence, in-app fallback, user-triggered notifications, and provider opening. Assistant-worker event detection/automatic handoff creation and provider-specific verification callbacks still need integration; do not claim the end-to-end assistant pause/resume is active yet.


## Notification deduplication (2026-12-08)
- RegistrationActionCenter now records the in-app action and creates the authenticated handoff, but does not send OS/browser notifications.
- HumanVerificationCenter is the single notification owner and sends a notification only after the persisted handoff is discovered. This avoids two notifications for the same registration checkpoint.
- This change is code-committed but awaits CI/build verification and a physical Android test.
