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

## Android APK and emulator smoke tests

Android testing is a separate CI path and is not part of Motor Test Engine. The Android workflow builds a debug APK, installs it on a disposable Android 35 emulator, launches the app, verifies that the remote Capacitor WebView loads the production site, captures runtime diagnostics, and checks the four primary native navigation tabs.

The emulator grants notification permission only inside its disposable environment so the app can start with that permission state. The current Android smoke script does **not** schedule or verify a local notification. It does not prove FCM delivery, notification tap routing, physical-device behavior, or force-stopped/background delivery.

Maestro was cancelled and removed from the repository's executable Android test path. Do not add it back as a required check or dependency. The maintained Android smoke runner is scripts/android-emulator-ci.sh, which invokes scripts/android-emulator-smoke.sh.

## Run locally

    npm install
    npm test
    npm run lint
    npm run build
    npx playwright install --with-deps chromium
    npm run test:e2e

The Android emulator workflow runs in GitHub Actions after a successful debug APK build. Playwright and Android emulator evidence are uploaded as separate artifacts and retained for fourteen days. The APK artifact is retained for fourteen days.

## Human-only boundaries

Real provider login, OTP, CAPTCHA, identity/face/KYC checks, legal consent, wallet approvals, and money movement remain human-controlled. Automated tests use disposable emulator state and synthetic fixtures only.

## Changed-feature test mapping and CI evidence

The required quality workflow runs npm run test:map before the suites. It compares changed files with test-map.json; implementation files without a mapping, or mappings that point to missing test files, fail the workflow. This is a guard against shipping untracked feature changes, not a claim that an AI has inferred perfect test cases. Add a specific test and a narrow mapping rule for each new feature.

The quality workflow runs on pushes to main, feature, and fix branches, and on pull requests. It executes the mapping guard, unit tests, TypeScript, production build, and Playwright. Playwright emits HTML and JUnit reports and uploads test evidence even when tests fail.

The Android workflow runs after a successful Build Android APK workflow on main or fix branches. It checks out the exact APK source commit, downloads that run's APK artifact, and runs the native emulator/WebView smoke checks. It does not run as part of the browser test workflow or Motor Test Engine.

See the test coverage matrix for the current mapping and honest integration boundaries.

## Notification change coverage contract

Changes to app/components/human-verification-center.tsx are mapped to Playwright coverage and the Android install/launch smoke script. Playwright checks the notification-center browser UI, safe unauthenticated handoff state, and push-token registration boundaries. Android smoke checks app installation, launch, WebView rendering, and native tab navigation only.

The Android smoke check does not verify local notification scheduling or OS notification visibility. A new behavior such as notification tap routing, permission-denial recovery, per-handoff reminders, or remote push needs a dedicated assertion and runtime test before that behavior can be marked covered. The existing FCM sender code and browser tests do not prove successful delivery to a physical device.
