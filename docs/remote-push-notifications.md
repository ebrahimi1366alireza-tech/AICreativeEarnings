# Remote Android push notifications

The app now has an Android FCM registration client, an owner-scoped device-token table, and an authenticated Supabase Edge Function that sends verification handoffs through Firebase Cloud Messaging. Local notifications continue to work independently.

## One-time Firebase setup

1. Open the Firebase Console and create or select a Firebase project.
2. Add an Android app with the exact package name `com.aicreativeearnings.app`.
3. Download that app's `google-services.json`. Do not commit this file to the repository.
4. In the GitHub repository settings, open **Secrets and variables → Actions → New repository secret**. Create `FIREBASE_GOOGLE_SERVICES_JSON` and paste the complete contents of `google-services.json` as its value. The Android APK workflow injects it into `android/app/google-services.json` only during the build and validates the package name.
5. In Firebase **Project settings → Service accounts**, generate a private key for the Firebase service account. Keep the JSON private.
6. In Supabase **Project → Edge Functions → Secrets**, add `FCM_SERVICE_ACCOUNT_JSON` with the complete contents of that service-account JSON. The Edge Function uses it only on the server to mint short-lived OAuth access tokens for the FCM HTTP v1 API. Never add this JSON to GitHub source, a client-side environment variable, or the app.

## Build and test

1. Run the **Build Android APK** workflow after both Firebase credentials are configured.
2. Install that newly built APK. Open **تأییدهای موردنیاز از شما → فعال‌سازی و آزمایش اعلان** and allow Android notifications.
3. The app registers its FCM token against the signed-in user's account. Tokens are stored in `public.push_devices` with row-level security; users can access only their own device rows.
4. Create a new pending verification handoff. The server calls the `push-notification` Edge Function, which sends the notification to that user's registered Android devices. Tapping it opens the relevant handoff inside the app.

## Security and limits

- The FCM service-account key remains in Supabase Edge Function secrets; it is never shipped in the APK.
- The push Edge Function requires a valid Supabase user JWT and checks that the pending handoff belongs to that user before sending.
- Invalid/unregistered FCM tokens are disabled after a delivery response identifies them.
- This integration currently targets Android only. iOS requires APNs credentials and separate native setup.
- Android push cannot be tested end-to-end until the Firebase Android config and service-account secret above are present. Without them, the existing local notification path remains available.
