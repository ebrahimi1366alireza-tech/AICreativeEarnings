# Private Job Intelligence MVP

## Isolation and access control
- This is a personal, owner-only module, separate from public AI Creative Earnings features.
- The page checks the authenticated Supabase user on the server.
- The status API independently checks the authenticated Supabase user.
- Both checks compare the verified account email with the server-only `JOB_INTELLIGENCE_OWNER_EMAIL` environment variable.
- If the environment variable is missing, access is denied by default.
- Never expose the owner email setting as a `NEXT_PUBLIC_*` variable.

## Initial scope
- Private career profile: headline, experience, skills, languages, target roles and countries, work mode, visa support, salary expectation and notes.
- The profile is stored locally first and included in the existing `workspace_state` cloud snapshot for the owner account after sign-in. The job page mounts the cloud-sync component so changes are synced from that route too.
- No LinkedIn or Indeed account connection, scraping of authenticated pages, CV upload, external AI processing, or application submission is implemented.
- Do not store passwords, identity documents, passport numbers, private keys or account recovery codes.

## Next stages
1. Confirm the owner email and configure `JOB_INTELLIGENCE_OWNER_EMAIL` in the deployment environment.
2. Add a private Supabase table with RLS keyed to `auth.uid()`; migrate the browser-only profile only after explicit user approval.
3. Add CV upload and parsing with user review before saving extracted data.
4. Add public job-source discovery and evidence-backed country, visa, salary and language filters.
5. Add application tracking and draft preparation. Sending applications always requires explicit user approval.

## Non-goals
- No public access for other app users.
- No automated login to LinkedIn or Indeed.
- No bypassing country restrictions or platform terms.
- No paid integrations or subscriptions without explicit approval.
