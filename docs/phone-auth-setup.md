# Phone authentication setup

AI Creative Earnings now includes application routes and UI for:

- Email/password authentication (existing flow).
- Phone signup and login using Supabase SMS OTP.
- Iran (+98) and Armenia (+374) country-code choices in the account UI.

Phone-only accounts are identified by the stable Supabase Auth user ID. Workspace sync uses that ID rather than an email address, so a phone-only account can sync across devices and changing its phone number does not change its workspace owner.

## Required hosted Supabase setup

The application code does not itself activate SMS delivery. Phone-number changes on an existing account are intentionally not included in this release: Supabase has documented a race involving stale, unconfirmed `phone_change` values that can associate a verified number with the wrong user record. This flow should remain disabled until a safe, server-side stale-pending-change cleanup and uniqueness strategy is implemented and verified. Before real phone signup/login can work:

1. Open the hosted Supabase project **AI-Creative-Earnings**.
2. Go to **Authentication → Sign In / Providers → Phone** and enable phone authentication.
3. Configure an SMS provider supported by Supabase Auth, such as Twilio, Vonage, or MessageBird. Provider credentials must be entered in the Supabase dashboard, never committed to Git or exposed to the browser.
4. Review provider pricing, destination-country coverage, sender registration requirements, and per-message charges before enabling paid SMS. No SMS provider or paid SMS plan is selected by this code change.
5. Configure Auth rate limits and CAPTCHA protections for production.
6. Add Supabase test phone numbers with fixed OTPs for non-billable development checks, then test real SMS delivery only after the provider and its costs are approved.

Supabase's default OTP request interval is rate-limited (currently documented as one request per 60 seconds); the OTP validity is controlled by the project's Auth settings. Do not assume every SMS provider can deliver to every Iranian or Armenian mobile number.

## Account identity and duplicate-account warning

Email/password signup and phone OTP signup are separate Supabase identity paths. If the owner already has an email account, they should continue signing in with that account rather than creating a second phone-only account. Account merging and attaching/changing a phone number on an existing account are not part of this release. Workspace data is scoped to the immutable Supabase user ID, so two separate auth users do not share the same cloud workspace.

## User flows

### New phone account or phone login

The UI sends the E.164 number to `/api/auth/phone/send`. Signup uses Supabase's `create_user: true`; login uses `create_user: false`. The six-digit code is verified through `/api/auth/phone/verify`. Session tokens remain in HTTP-only cookies.

### Attach or change phone on an existing account

An existing signed-in account can continue using its current email or phone identifier. Changing the phone number attached to an existing account is intentionally deferred due to the documented pending-phone verification race; do not add a client-side workaround or use privileged access to `auth.users` without a reviewed migration and cleanup design.

### Supported input

The UI currently offers +374 (Armenia) and +98 (Iran). The API validates E.164 international numbers and does not hard-code a restriction to those two countries.

## Not claimed as complete

- SMS provider configuration and actual SMS delivery are not enabled or verified by this code change.
- No phone number, OTP, provider credential, or SMS secret is stored in the repository.
- The application cannot make external platforms accept an Iranian or Armenian phone number; each platform applies its own country and verification rules.
- Real-account end-to-end tests still require the user to enter their own OTP. Never ask the user to share an OTP in chat.

## PayPal payout hold (user-controlled)

PayPal is listed in the account payout area as a planned method, but it is intentionally locked. The app must not accept or activate an opportunity whose payout, payout provider, or withdrawal route identifies PayPal until the account owner explicitly confirms that their own PayPal account is ready. This is a user instruction, not a statement that PayPal is unavailable in general. Do not connect an account, collect PayPal credentials, or start a PayPal payout flow while the hold is active. Other payout methods continue to be assessed under the normal country, citizenship, KYC, fee, and withdrawal checks.
