# TinyFish Browser/Agent disabled by project policy

## Current policy

TinyFish Browser and TinyAgent are **hard-disabled** in this project. The worker adapter always returns `disabled_by_policy`, regardless of API keys, environment flags, saved-profile settings, per-job approvals, or paid-use flags. There is no environment-variable override.

This is intentional. TinyFish Browser/Agent is wallet-metered, including on the Hobby plan. No browser run, profile reuse, wallet charge, credit top-up, or paid fallback is allowed under the current project policy.

## What remains available

The separate TinyFish research adapter may use only the Hobby/free quota for TinySearch and TinyFetch. Its existing API key and global research configuration remain available for those endpoints. Browser disablement does not disable the research adapter.

## Diagnostics

The worker reports:

- `tinyFishBrowserStatus: disabled_by_policy`
- `tinyFishBrowserConfigured: false`
- `tinyFishBrowserEnabled: false`
- `tinyFishBrowserPolicyDisabled: true`
- Saved-profile reuse and browser free-tier confirmation are reported as false because those browser capabilities are not enabled.

The shared TinyFish API key may still be configured for the separate Search/Fetch research adapter. Its presence does not enable Browser/Agent.

## Re-enabling

Do not add an environment-variable escape hatch or change this policy as part of routine development. Re-enabling Browser/Agent requires a new, explicit user decision and a separate security review. Until then, keep the hard-coded policy kill switch in place.

## Verification

Run:

```bash
node --test tests/tinyfish-browser-adapter.test.mjs
node --test tests/assistant-worker-diagnostics.test.mjs
node --test tests/task-execution-router.test.mjs
```

All browser tests use mocked dependencies and assert that no network request is made. They do not contact TinyFish or spend wallet balance.
