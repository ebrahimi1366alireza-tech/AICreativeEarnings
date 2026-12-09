# Automated test coverage matrix

This matrix describes what CI actually executes. A mapped test file is a required coverage pointer, not proof that every external provider is integrated.

| Area | Automated runner | Current coverage | Evidence / boundary |
| --- | --- | --- | --- |
| Type safety and production build | TypeScript / Next.js | Full configured TypeScript check and production build | CI job summary |
| Unit and assistant logic | Node test runner | All files matched by `tests/*.test.mjs` | Test output |
| Browser UI | Playwright | Dashboard, primary workspaces, opportunity/order/ledger flows, backup export, notification-center navigation and activation-action visibility, selected auth/API boundaries | HTML, JUnit, traces/screenshots/videos on failure |
| Notification center and permission entry point | Playwright | Notification center opens; activation/test action is visible; unauthenticated handoff state is rendered safely | Browser test report; browser test does not validate native Android permission UI |
| Android local notification | Maestro + Android emulator | APK install/launch, notification-center open, explicit local test-notification action, notification visible in Android notification shade | Maestro log, Android logcat, notification dump, screenshot; permission is pre-granted inside disposable emulator |
| Changed-file coverage mapping | `scripts/check-test-map.mjs` | Every changed implementation file must match a rule in `test-map.json` and reference existing test files; changes to `human-verification-center.tsx` explicitly map to both Playwright and Maestro | Required CI check |
| APK packaging | Capacitor + Gradle | Debug APK build and artifact upload | APK artifact |

## Notification change contract

A change to `app/components/human-verification-center.tsx` must keep both test layers mapped:
1. Playwright checks the notification-center browser UI, safe unauthenticated handoff state, and that push-token registration is not available without an authenticated session.
2. Maestro builds/installs the Android APK, opens the notification center, invokes the explicit local test-notification action, opens the Android notification shade, and checks the OS notification.

The mapping guard verifies that these test files exist. The quality and Android workflows execute their respective suites on pushes and pull requests; the guard does not generate new assertions automatically. If a new notification capability is added (for example tap-through routing, denied-permission recovery, per-handoff reminders, or remote push), add the corresponding assertion/flow before treating that capability as covered.

## How the mapping guard works

1. CI calculates changed files against the pull-request base or previous push commit.
2. Implementation paths are matched against `test-map.json`; the first matching rule is used.
3. A changed implementation file with no rule, or a rule pointing to a missing test file, fails the check.
4. The unit, browser, and Android suites still run independently; a mapping does not replace execution.

When adding a feature, add or refine a narrow rule and add the actual relevant test before considering the feature complete. Broad fallback rules exist for existing legacy areas and should be narrowed as coverage grows.

## Current limitations that must remain visible

- Browser-local persistence tests do not prove authenticated Supabase persistence.
- Unauthenticated API tests prove access boundaries, not successful authenticated workflows.
- The current Maestro flow pre-grants notification permission in the disposable emulator; it does not test the Android permission prompt or denied-permission recovery.
- The current Android test verifies local notification scheduling/OS visibility, not notification tap routing or delivery for a real handoff.
- New human-verification handoffs now make a best-effort authenticated call to the `push-notification` Edge Function after the database insert; a remote-send failure never rolls back or hides the saved handoff. The Edge Function sends only to the signed-in user's registered Android devices.
- Remote FCM delivery is NOT VERIFIED: `push_devices` currently has zero registered devices, and the Supabase `FCM_SERVICE_ACCOUNT_JSON` secret has not been verified as configured. The user's `google-services.json` is Android client configuration, not the server service-account private key. Do not claim remote or force-stopped delivery until a device token is registered and a real FCM test succeeds.
- No production account, OTP, CAPTCHA, KYC, legal consent, wallet approval, or real money movement is automated.
- Gemini, social OAuth, cloud sync, remote push, and payout providers require dedicated test credentials or isolated provider sandboxes before their real integrations can be marked verified.
- Maestro emulator success is not a physical-device test.
- A passing debug APK build is not a signed production release.
- The repository workflow runs checks, but blocking a Vercel deployment or protecting the main branch also requires repository/deployment branch-protection configuration. Do not describe that gate as enforced until GitHub ruleset and Vercel deployment behavior are verified.

## Artifacts and retention

- Playwright HTML/JUnit and failure evidence: 14 days.
- Android Maestro diagnostics: 14 days.
- Debug APK: 14 days.

All test data must be synthetic or disposable. Never use the user's production account or bypass provider verification.
