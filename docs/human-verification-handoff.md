# Human verification handoff

This feature stores only task metadata. Never send/store passwords, OTPs, passport scans, face images, biometric templates, recovery codes, KYC documents, or provider session tokens.

## Flow
- Authenticated assistant/backend creates a `human_verification_handoffs` row using the authenticated user's identity. The browser UI lists pending tasks from `/api/verification-handoffs`.
- The user opens the official HTTPS provider URL from the app. On Android the Capacitor Browser plugin opens the system browser/custom tab.
- If the provider supports an app redirect, configure its approved return URL to `https://ai-creative-earnings.vercel.app/?verification_handoff=<handoff-id>`. Provider support is required; the app cannot force an arbitrary third-party site to redirect.
- If redirect is unavailable, the task remains in the app. The user can request a local notification; tapping it returns to the app and focuses the task.
- Browser notification fallback requires user permission. If notifications are denied, the in-app task list remains the fallback.
- “I completed this step” records only a user assertion. It must never set `verified`; a provider callback or trusted server-side evidence is required for that state.

## Deployment requirements / limitations
- Apply migration `202612080001_human_verification_handoffs.sql` to the linked Supabase project before enabling this panel in production.
- The current APK workflow generates the Android project during CI. Confirm Android notification permission handling on a physical device and add the app's intent-filter/deep-link configuration to the generated Android manifest before claiming provider-return deep links work.
- This first slice provides authenticated persistence, in-app fallback, user-triggered notifications, and provider opening. Assistant-worker event detection/automatic handoff creation and provider-specific verification callbacks still need integration; do not claim the end-to-end assistant pause/resume is active yet.
