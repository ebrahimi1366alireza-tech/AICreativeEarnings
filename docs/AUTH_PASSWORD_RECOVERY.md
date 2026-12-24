# Password recovery and account security setup

The app uses Supabase Auth's implicit recovery redirect and immediately exchanges the returned access/refresh token pair for server-side HttpOnly cookies.

## Required Supabase Auth settings

1. Set the Auth Site URL to `https://ai-creative-earnings.vercel.app`.
2. Keep the password recovery email template on the standard Confirmation URL flow. The app expects Supabase to redirect back to the Site URL with `type=recovery`, `access_token`, and `refresh_token` in the URL fragment.
3. Configure a production SMTP provider before relying on password recovery at scale. Supabase's built-in email sender is best-effort and rate-limited.
4. The app enforces a 12–128 character password length at account creation and password recovery.
5. Leaked-password protection uses HaveIBeenPwned and is available only on Supabase Pro and above. This project is currently on the Free plan, so this control cannot be enabled without a plan upgrade. No paid upgrade is made automatically.

## Security behavior

- Recovery requests return the same message whether the email exists or not.
- The browser removes the token fragment from the address bar before exchanging it.
- The server validates the access token, rotates the refresh token, and sets HttpOnly, Secure (in production), SameSite=Lax cookies.
- Password updates require the authenticated cookie session and a 12–128 character new password.
- New account creation enforces the same 12–128 character limit on both client and server.
- Tokens and passwords are not written to localStorage or application tables.
