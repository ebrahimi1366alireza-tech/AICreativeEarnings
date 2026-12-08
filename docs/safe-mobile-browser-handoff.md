# Safe mobile browser handoff

## Status

This repository supports **user-mediated browser handoff**, not remote control of the user's personal Chrome profile. The Capacitor app opens an HTTPS provider page through Android's system browser / Custom Tab, stores a server-side handoff record, and lets the user return to the app and report that the step is complete. The app must not claim that it can inspect the provider page or verify completion unless the provider supplies a trusted callback.

## Why there is no direct Chrome-session bridge

Android Chrome does not expose its cookies, passwords, or authenticated tabs to another app. A Capacitor Custom Tab is also isolated from the app's WebView storage. An embedded WebView has separate cookies and may be rejected by Google OAuth. Therefore:

- Do not copy Chrome cookies, session tokens, passwords, OTPs, or browser databases into AI Creative Earnings.
- Do not use Accessibility Service to scrape arbitrary screens or automate account actions.
- Do not enable remote debugging / ADB as a production browser-control mechanism.
- Do not claim a Google sign-in in a cloud browser will inherit the user's phone session.
- Do not mark a verification step as verified based only on the user's tap. Keep `user_marked_complete` distinct from provider-confirmed `verified`.

## Supported flow

1. The app creates a `human_verification_handoffs` record for a specific provider action.
2. The app opens the provider's HTTPS URL using the existing Capacitor Browser handoff. On Android, the system Custom Tab may use the browser's existing signed-in state, but this is browser-dependent and is never read or copied by the app.
3. For supported tasks, the app can display a bounded set of non-sensitive prepared text fields with one-tap copy controls. The user pastes each value into the matching field on the official site and reviews it there.
4. The user completes login, OAuth consent, CAPTCHA, phone OTP, KYC, or final legal confirmation directly with the provider.
5. The user returns to AI Creative Earnings. The app refreshes the handoff and may let the user mark the step complete.
6. The assistant continues only with non-sensitive work. The provider's own confirmation page, official callback, or independently verifiable account state is required before setting `verified`.

## Freelancer profile workflow

For Freelancer, the app now has a **Prepare Freelancer profile text** action in the registration panel. It opens the official Freelancer site and presents the previously drafted professional headline, profile summary, and skills as individual copy buttons. The user completes Google sign-in in the browser, pastes the prepared values into the profile form, checks the result, and chooses whether to save it. This is assisted copy/paste, not DOM autofill or remote browser control. Do not claim that the app can inspect the personal Chrome session or that profile changes were saved. Genuine portfolio samples still need to be created separately.

## Future integration gates

A future browser integration may be added only if it has all of the following:

- Explicit, revocable user consent and a clear per-task scope.
- A documented Android-supported integration that does not extract Chrome credentials or cookies.
- No broad Accessibility permission for general-purpose screen scraping.
- A visible foreground indicator whenever an agent can interact with a page.
- A domain allowlist, action log, and user confirmation before profile changes, submissions, purchases, contracts, or financial actions.
- Human-only handling for passwords, OTPs, identity documents, biometrics, CAPTCHA, and legal consent.
- Tests proving that the integration cannot read unrelated tabs, password stores, or other apps.

Until those gates are met, the existing handoff center is the supported design. This is a deliberate security boundary, not a missing setting in Chrome.
