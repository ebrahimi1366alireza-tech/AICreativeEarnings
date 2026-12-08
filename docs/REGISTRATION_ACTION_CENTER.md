# Registration Action Center

The app provides a foreground handoff panel and a native Android notification/browser handoff for owner-required registration steps.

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

Supported `kind` values: `email`, `phone`, `captcha`, `face`, `document`, `manual`.
Only HTTPS destinations are accepted. The request is stored in browser local storage
and opens the in-app action dialog while the app is in the foreground.

## Android handoff

- On a native Capacitor Android build, the app asks for Android notification permission
  only after the user taps **فعال‌سازی اعلان اندروید**.
- When permission is granted, a new action schedules a local Android notification.
  Tapping that notification brings the app forward and attempts to open the matching official HTTPS provider page in the Android browser; the matching action dialog remains available in the app.
- Tapping **بازکردن در Chrome گوشی** uses Capacitor Browser to open the official HTTPS
  destination in the Android system browser / Chrome Custom Tab. The cloud desktop is
  not involved in the user's verification session.
- The user completes email, SMS, face or document checks directly with the official
  provider and returns to the app by closing the browser tab.
- Browser builds retain the best-effort Web Notification fallback.

## Session and security boundaries

A cloud-browser cookie/session is not copied to the phone. If a provider requires
a logged-in session, the user may need to sign in again in Chrome. Sensitive steps
must be initiated in the phone browser when the provider requires the phone camera,
SMS access, passkey or device-bound checks.

Passwords, one-time codes, face scans, identity documents and wallet secrets are
never collected by this component. Only HTTPS destinations are accepted. This is
a user handoff UI, not a registration bot or an identity-verification bypass.

## Limits and verification

- Android cannot be forced to foreground without user interaction. A local notification
  is the supported handoff when the app is backgrounded or closed, subject to Android
  notification permission and battery/vendor restrictions.
- Chrome Custom Tab is provided by the Android system and commonly uses Chrome when
  installed; the exact browser provider follows Android's available Custom Tabs handler.
- The native plugins are compiled into the APK by the Android workflow's
  `npx cap sync android` step. The APK must be rebuilt and installed before native
  notification/browser behavior exists on a device.
- Existing registration and KYC flows must call `requestRegistrationAction` when
  they reach a user-required step. This integration contract does not mean existing
  platform signups already emit events.
- Queue storage remains per browser/app installation (localStorage), not synchronized
  across devices.

## Manual Android smoke test

1. Install the newly built APK and open the app.
2. Tap **فعال‌سازی اعلان اندروید** and allow notifications in Android.
3. Trigger a test action from a client registration flow using a valid HTTPS URL.
4. Confirm a system notification appears; tap it and confirm the matching action dialog
   opens in the app.
5. Tap **بازکردن در Chrome گوشی** and confirm the official page opens outside the app's
   cloud browser environment.
6. Close the browser tab and confirm the app remains available for the user to mark
   the action complete.

A successful CI APK build alone is not proof of device-level notification permission,
notification tap routing, or the selected Custom Tabs browser. Those require a real
Android device test.
