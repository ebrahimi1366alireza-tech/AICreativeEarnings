# Provider quota and free-fallback policy

Status: **policy module and unit tests only; not yet wired to the Edge Function or persistent quota ledger.**

## Required behavior

- Use a provider only when it is enabled, API-routable, explicitly verified as free for the intended account/region/use, and explicitly marked `paid: false`.
- Record the provider's actual quota period (`daily`, `weekly`, `monthly`, `rolling`, or `lifetime`), limit, usage, and next reset timestamp from an authoritative provider source or a clearly labeled manual observation.
- Do not infer that a free web allowance is a free API allowance.
- Every quota snapshot must include `observedAt`. Snapshots older than 24 hours are stale by default (a provider may set a stricter `maxSnapshotAgeMs`); timestamps more than five minutes in the future are invalid. Missing, stale, future-dated, unknown, exhausted, or inaccessible snapshots skip that provider.
- Try the next eligible free provider. If none remains, leave the job queued or paused.
- Never fall back to a paid route, overage, card-backed trial, or automatic credit purchase.
- Persist a reservation before each external call and reconcile actual usage after the response. Release reservations only when the request is known not to have been accepted.
- Keep manual consumer tools (for example, browser-based creative services) out of API routing. They may appear as manual tasks in the app.

## Implemented foundation

`lib/provider-quota-policy.mjs` evaluates a server-owned quota snapshot and selects the next eligible free API provider. It deliberately refuses incomplete quota data and paid routes. Unit tests cover monthly quota exhaustion/reset, missing/unknown/stale/future-dated quota snapshots, manual-only providers, and fallback selection.

## Not implemented yet

- Provider-specific official quota verification and account/region checks.
- Persistent provider quota snapshots and atomic reservation/reconciliation in Supabase.
- Provider credentials and endpoint configuration.
- Integration with `ai-model-adapter.mjs` and the assistant worker.
- Creative image/video/audio API routing. The current creative producer remains a planner; manual Krea/Dreamina/Canva flows are not server APIs.

No credentials, provider accounts, paid services, or production settings are changed by this module.
