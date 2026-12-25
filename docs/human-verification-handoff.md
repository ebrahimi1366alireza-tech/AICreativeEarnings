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
- RegistrationActionCenter records the in-app action and creates the authenticated handoff. The API attempts remote FCM delivery and returns an explicit status: sent, not configured, no registered devices, or failed.
- When FCM succeeds, the server marks the handoff as notified so HumanVerificationCenter does not also schedule a local alert. If remote delivery is unavailable, HumanVerificationCenter remains the local-notification fallback.
- The UI never reports a push as sent merely because an attempt was made.
- Remote Android push requires the separate FCM_SERVICE_ACCOUNT_JSON secret in Supabase Edge Function secrets. The Android google-services.json used by the APK build is not a substitute for this server-side service-account secret.
- This change is code-committed but awaits CI/build verification and a physical Android test.

## Assistant-job checkpoint binding
- A task-execution request may include one structured `humanCheckpoint` with an allowed action type, a short title/description, and an official HTTPS provider URL. The task form exposes this as an optional section; the checkpoint metadata is not sent to Gemini.
- The worker creates the authenticated owner's handoff through a service-role-only path, binds it to the exact `assistant_jobs.id`, and changes that job to `paused_for_human`. Paused jobs are not claimed by the scheduled worker.
- When the owner selects “انجام شد”, the authenticated completion RPC records `user_marked_complete` and requeues the same job once. It removes the consumed checkpoint from the payload so the resumed run does not pause at the same checkpoint again.
- Resume starts the deterministic pipeline from its beginning, not from an arbitrary in-memory instruction pointer. Any model calls still require the job's explicit external-processing consent and current assistant grants.
- The user's completion assertion never sets `verified`; only trusted provider-side evidence may do that. Expired or repeated assertions cannot resume the job.


## Platform-specific KYC checkpoint preparation

- In the task form, the owner can enter the platform's KYC requirement, the official page where the action is performed, and the official policy/evidence page for citizenship and residence acceptance.
- The "prepare KYC checkpoint" helper classifies passport-only, face/liveness-only, address-proof and combined passport/face requirements. Combined requirements create one checkpoint for the platform's complete KYC flow.
- A KYC checkpoint is rejected server-side unless the owner explicitly confirms that the official eligibility source was reviewed and supplies a valid HTTPS evidence URL. The evidence URL is appended to the persisted handoff description.
- Tokenized/session URLs are rejected. The user opens the target platform's public verification page in Chrome and completes any passport upload, selfie/liveness or address step there. The app never receives or stores passport images, selfies, biometric data, passwords or OTPs.
- Completing the checkpoint only records the owner's assertion and resumes the same assistant job. It does not set the provider status to `verified`; platform-specific acceptance must be confirmed separately through trusted provider evidence or the platform itself.
- Requirement classification is based on text entered by the owner. The app does not independently research or certify a platform's citizenship/residence policy; the owner must review the official evidence link.
