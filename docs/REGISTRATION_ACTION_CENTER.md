# Registration Action Center

The app now has a foreground handoff panel for registration steps that require the account owner.

## Trigger contract

A registration flow can import `requestRegistrationAction` from
`app/components/registration-action-center` and call it when the user must act:

```ts
requestRegistrationAction({
  id: "rollercoin-email-confirmation",
  title: "تأیید ایمیل برای ادامه ثبت‌نام",
  platform: "RollerCoin",
  kind: "email",
  reason: "لینک تأیید ایمیل را در سایت رسمی باز و تأیید کن.",
  url: "https://rollercoin.com/"
});
```

Supported `kind` values: `email`, `phone`, `face`, `document`, `manual`.
Only HTTPS destinations are accepted. The request is stored in browser local storage,
opens the in-app action dialog while the app is in the foreground, and can issue a
browser Notification when the user has granted notification permission.

## User safety

- Passwords, one-time codes, face scans, identity documents and wallet secrets are
  never collected by this component.
- The user opens the official site and completes the sensitive step there.
- The user marks the step complete or postpones it in the app.
- This is a handoff UI, not a registration bot and not an identity-verification bypass.

## Important runtime limits

- A web page cannot force Android to foreground an app while the app is closed.
- Browser Notifications are best-effort and depend on browser/WebView support and
  notification permission. A native Android push/local-notification bridge is not
  included in this change.
- Existing registration and KYC flows must call `requestRegistrationAction` when
  they reach a user-required step. This commit installs the action center and its
  integration contract; it does not claim that existing platform signups already
  emit these events.
- Queue storage is currently per browser installation (localStorage), not yet
  synchronized across devices.

## Manual smoke test

From a client-side registration flow, call the helper with a valid HTTPS URL.
The modal should open immediately, the action should remain queued after refresh
until marked complete, and the official destination should open only after the
user taps the link. Test notification permission separately on supported Android
browsers; do not treat desktop/browser notification success as proof of native APK
notification support.
