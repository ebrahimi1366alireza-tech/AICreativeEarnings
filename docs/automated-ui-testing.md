# Automated UI testing

The app uses layered, unattended automation. The user should not have to manually walk through routine app tests.

## Browser and API tests

**Playwright** runs in GitHub Actions after the production build. It covers:
- Main dashboard and all primary workspace navigation.
- Opportunity creation, status changes, and browser-local persistence.
- Production order creation, status changes, and browser-local persistence.
- Income ledger pending-versus-received behavior.
- Encrypted backup export and filename validation.
- Notification center navigation, availability of the activation action, and the unauthenticated state.
- Authentication boundaries for assistant status, social connections, human-verification handoffs, and cloud workspace sync, including unauthenticated handoff creation.
- Safe unauthenticated auth status.

These browser tests validate UI behavior and API security boundaries. Local browser storage is not evidence of Supabase cloud persistence. Signed-in tests require a dedicated disposable test account and isolated test data; never use the user's production account or bypass OTP, CAPTCHA, KYC, legal consent, or wallet approval.

## Android APK and notification test

**Maestro** runs against the generated debug APK on an API 34 Android emulator. The flow navigates through the primary workspaces, opens the human-verification center, and invokes the app's explicit local-notification activation/test action.

The workflow grants the Android 13+ notification permission only inside the disposable emulator, then verifies that the scheduled test notification is present in Android's notification service. This is an automated emulator check, not a request for the user to tap through the app.

Current implementation uses Capacitor Local Notifications. It can schedule on-device notifications while the app is running or when the OS can deliver scheduled local notifications. It is **not remote push** and cannot reliably notify a force-stopped app about a newly created server-side handoff. FCM/APNs remote delivery, device-token registration, server-side sending, and force-closed/background delivery remain separate work.

## Run locally

    npm install
    npm test
    npm run lint
    npm run build
    npx playwright install --with-deps chromium
    npm run test:e2e
    npm run test:android:ui

GitHub Actions retains Playwright screenshots, video, traces, and reports for fourteen days. Android APK artifacts are retained for fourteen days.

## Human-only boundaries

Real provider login, OTP, CAPTCHA, identity/face/KYC checks, legal consent, wallet approvals, and money movement remain human-controlled. Automated tests use disposable emulator state and synthetic fixtures only.


## Changed-feature test mapping and CI evidence

The required quality workflow now runs `npm run test:map` before the suites. It compares changed files with `test-map.json`; implementation files without a mapping, or mappings that point to missing test files, fail the workflow. This is a guard against shipping untracked feature changes, not a claim that an AI has inferred perfect test cases. Add a specific test and a narrow mapping rule for each new feature.

The quality workflow runs on pushes to main/feature branches and pull requests. It executes the mapping guard, unit tests, TypeScript, production build, and Playwright. Playwright emits HTML and JUnit reports and uploads test evidence even when tests fail.

The Android workflow builds the debug APK, installs it on an API 34 emulator, and runs the Maestro flow. The driver startup timeout is extended for slower CI emulators. Emulator logs, notification-service output, and a final screenshot are uploaded even when the UI flow fails.

See [the test coverage matrix](test-coverage-matrix.md) for the current mapping and honest integration boundaries.


## Notification change coverage contract

Changes to `app/components/human-verification-center.tsx` are explicitly mapped to both `e2e/app-smoke.spec.ts` and `maestro/flows/app-launch.yaml`. The quality workflow runs Playwright; the Android workflow builds the APK and runs Maestro. Therefore, after this mapping is committed, later changes to this notification component automatically trigger the relevant existing suites in CI.

This is not automatic test-case generation. A new behavior such as notification tap routing, permission-denial recovery, per-handoff reminders, or remote push needs a new assertion/flow added when that behavior is implemented. The current Maestro test pre-grants permission in its disposable emulator and checks local notification visibility only; it does not verify FCM/APNs or physical-device delivery.
