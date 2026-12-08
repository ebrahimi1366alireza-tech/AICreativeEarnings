# Automated UI testing

This project uses two free, open-source UI automation tools:

- **Playwright** tests the Next.js web experience in Chromium.
- **Maestro** tests the Capacitor Android APK on an Android emulator.

## Browser tests

Run the deterministic tests and production build, then install Chromium and execute the browser checks:

    npm install
    npm test
    npm run lint
    npm run build
    npx playwright install --with-deps chromium
    npm run test:e2e

The initial suite checks that the home dashboard renders its workflow and that the main navigation opens the opportunities workspace and its form. On failure, Playwright retains screenshots, video, and traces. GitHub Actions uploads its report for seven days.

## Android smoke test

The Android APK workflow builds the debug APK, installs it on an API 35 emulator, and runs:

    npm run test:android:ui

The first Maestro flow launches com.aicreativeearnings.app and checks the dashboard and order workflow. The emulator job is deliberately separate from the web quality job.

## Scope and safety

These are UI smoke tests, not proof that every business integration or payment works. Expand the flows as application sections stabilize. Real provider login, CAPTCHA, SMS/email OTP, identity/face/KYC checks, legal consent, wallet approvals, and money movement remain human-controlled. Never put production credentials or real wallet secrets in test fixtures.
