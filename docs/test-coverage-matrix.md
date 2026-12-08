# Automated test coverage matrix

This matrix describes what CI actually executes. A mapped test file is a minimum coverage pointer, not proof that every external provider is integrated.

| Area | Automated runner | Current coverage | Evidence / boundary |
| --- | --- | --- | --- |
| Type safety and production build | TypeScript / Next.js | Full configured TypeScript check and production build | CI job summary |
| Unit and assistant logic | Node test runner | All files matched by `tests/*.test.mjs` | Test output |
| Browser UI | Playwright | Dashboard, five primary workspaces, opportunity/order/ledger flows, backup export, notification center, selected auth/API boundaries | HTML, JUnit, traces/screenshots/videos on failure |
| Android UI | Maestro + Android emulator | APK installation, primary navigation, human-verification center, local notification activation and OS notification check | Maestro log, Android logcat, notification dump, screenshot |
| Changed-file coverage mapping | `scripts/check-test-map.mjs` | Every changed implementation file must match a rule in `test-map.json` and reference an existing test file | Required CI check |
| APK packaging | Capacitor + Gradle | Debug APK build and artifact upload | APK artifact |

## How the mapping guard works

1. CI calculates changed files against the pull-request base or previous push commit.
2. Implementation paths are matched against `test-map.json`.
3. A changed implementation file with no rule, or a rule pointing to a missing test file, fails the check.
4. The unit, browser, and Android suites still run independently; a mapping does not replace execution.

When adding a feature, add or refine a narrow rule and add the actual relevant test before considering the feature complete. Broad fallback rules exist for existing legacy areas and should be narrowed as coverage grows.

## Current limitations that must remain visible

- Browser-local persistence tests do not prove authenticated Supabase persistence.
- Unauthenticated API tests prove access boundaries, not successful authenticated workflows.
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
