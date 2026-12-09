# Autonomous maintenance agent

Status: workflow committed; activation depends on the repository's existing `GEMINI_API_KEY`
Actions secret and GitHub Actions permission to create pull requests. A successful run is
required before calling the agent operational.

## What it does

The workflow runs when either the App quality checks or Build Android APK workflow finishes
with a failure, once weekly, or by manual dispatch. It starts a bounded Gemini CLI session
using the repository's saved tool catalog and provider quota policy.

It is intended to:
- diagnose failed CI and locate the specific failing test or build step;
- inspect the saved free-tool candidates before considering a replacement;
- verify that a candidate is maintained, appropriately licensed, secure, compatible, and
  genuinely free for the required API use;
- propose a small repair or replacement integration in a dedicated branch and pull request;
- create an issue instead when evidence is incomplete or a safe code change is not justified.

## Tool selection order

1. Fix the existing implementation if possible.
2. Check `docs/OPTIONAL_FREE_TOOLKIT.md`, `docs/PROVIDER_QUOTA_FALLBACK.md`,
   `docs/reference-repositories/ai-tools-candidates.md`, and `docs/tool-reviews/`.
3. Re-check upstream license, maintenance, release integrity, API availability, free-tier
   terms, quota period, region/account requirements, privacy and total operating cost.
4. Add only the smallest tested integration. Manual browser tools must not be mistaken for
   server APIs. A free router/gateway does not provide free inference credits.
5. If no verified free route remains, pause the affected task and report the blocker. Never
   switch to paid usage, overage, a card-backed trial or automatic credit purchase.

## Safety boundary

The agent can read repository information and create branches, issues and pull requests. It
cannot push to `main`, merge, deploy, change production data, register accounts, complete
KYC/OTP/CAPTCHA, connect wallets, sign transactions, pay, or submit external work. It must
not inspect or expose secret values or transmit private identity, financial, credential, or
production data to model providers. Security and eligibility checks must not be weakened to
make a build pass.

A pull request is not a completed repair. The normal CI workflows must pass before a change
is considered validated. Human review and merge remain required.

## Limits and activation

- GitHub Actions is event-driven/scheduled, not an always-on daemon.
- The Gemini free quota is account-specific and can stop a run. This workflow has no paid
  model fallback.
- If `GEMINI_API_KEY` is missing, expired, restricted or quota-exhausted, the agent cannot
  perform model-based diagnosis. The workflow failure itself must be visible in Actions.
- The workflow does not have a tool to read secret values and must not try to discover them.
- First activation is verified only after a manual run completes and its output/PR is reviewed.

## Operational success criteria

- A failed quality/APK workflow triggers a maintenance run.
- The run identifies the actual failed step and references evidence.
- Candidate replacement decisions cite upstream evidence and distinguish API use from manual use.
- Changes are isolated in a PR and pass normal CI before human merge.
- No paid usage or production-side effects occur.
