# Autonomous maintenance agent

Status: **workflow source committed; runtime is opt-in and not currently verified as active.** The current workflow is `.github/workflows/autonomous-maintenance.yml`.

## Trigger and activation

- Triggers: completion of App quality checks or Build Android APK, weekly schedule, or manual dispatch.
- Scheduled expression: `17 5 * * 1` UTC (weekly Monday run), not a daily 12:00 cycle.
- The job runs only when the repository variable `AUTONOMOUS_MAINTENANCE_ENABLED` equals `true`; failed-workflow triggers must also satisfy the workflow's failure condition.
- The job uses the pinned Gemini CLI GitHub Action and `GEMINI_API_KEY` secret with model `gemini-3.5-flash-lite`.
- The workflow has no paid model fallback. Do not enable the opt-in variable, add/rotate secrets, or authorize paid usage without explicit owner approval.
- Recent runs observed in this work were skipped because the opt-in condition was not satisfied. Do not describe the workflow as running in the background.

## What it can do when explicitly enabled

- Diagnose a triggering CI failure and inspect the related commit, changed files, tests, and workflow definitions.
- On scheduled/manual runs, inspect repository health, recent CI failures, stale dependencies, and documented provider/tool quota constraints.
- Prefer fixing the existing implementation over adding dependencies.
- Review candidate tools for license, maintenance, security, compatibility, privacy, region/account requirements, real API-vs-manual capability, and total cost.
- Propose a small repair or replacement integration in a dedicated branch and pull request.
- Create or update an issue if evidence is incomplete or no safe change is justified.

## Current project boundary

- Work only on AI Creative Earnings.
- Current priority is app infrastructure: task execution, QC, private artifacts, human approval, delivery, earnings logging, and Android build.
- Do not search for, register for, apply to, or accept paid opportunities until the complete in-app execution package is ready and verified.
- Do not use cooking/chef experience in the app's work profile.
- OpenHands and OpenCode are external coding tools; this workflow does not invoke them.

## Safety boundary

The agent can read repository information and create branches, issues, and pull requests. It cannot push to `main`, merge, deploy, change production data, register accounts, complete KYC/OTP/CAPTCHA, connect wallets, sign transactions, pay, or submit external work. It must not inspect or expose secret values or transmit private identity, financial, credential, or production data to model providers.

A pull request is not a completed repair. Normal CI workflows must pass before a change is considered validated. Human review and merge remain required.

## Operational success criteria

- A failed quality/APK workflow triggers a maintenance run only when the opt-in conditions are met.
- The run identifies the actual failed step and references evidence.
- Candidate replacement decisions cite upstream evidence and distinguish API use from manual use.
- Changes are isolated in a PR and pass normal CI before human merge.
- No paid usage or production-side effects occur.
- The workflow is not described as 24/7, always-on, or daily unless the trigger configuration and successful run history prove that claim.
