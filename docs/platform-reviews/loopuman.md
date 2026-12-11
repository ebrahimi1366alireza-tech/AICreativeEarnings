# Loopuman worker onboarding review

Checked: 2026-12-11
Decision: `review_required` — potentially aligned with no-deposit and crypto-first requirements, but worker KYC, Armenian availability, Iranian-passport acceptance, live task availability and personal-wallet withdrawal remain unverified.

## Worker access

- Official worker entry point: Telegram bot https://t.me/Loopuman_Bot
- Official pages say workers can use Telegram, WhatsApp or web, but the dedicated WhatsApp page says WhatsApp is for requesters only. Use Telegram for worker onboarding.
- The website advertises workers in 100+ countries / worldwide. This is not proof that a particular task is available in Armenia or that an Iranian passport will pass verification.
- Workers are described as verified humans. Public pages say to complete any verification required by a task, but do not specify a universal identity-document/KYC procedure or passport-country acceptance. Keep both unknown.
- The OpenAPI spec applies API-key security globally to task listing; no public live-task list was verified. The task cards on browse-tasks are explicitly examples of common task types, not proof of live tasks. API agent registration is not worker registration.

## Work and payout

- Supported worker task categories include research, surveys, writing, translation, data labeling, content moderation, AI feedback/RLHF, physical verification and first-person video.
- Worker share: 80% of the task budget; platform fee: 20%.
- Minimum withdrawal: USD 1 equivalent.
- Advertised withdrawal fee: zero.
- Approved payouts are listed as USDm, USDT or USDC on Celo, typically around 8 seconds after approval. Timing is not guaranteed.
- No bank account is required according to the official site. The official public pages do not yet prove that the user can withdraw directly to their existing personal wallet rather than through MiniPay/Valora or another supported wallet flow.
- No worker subscription or deposit is advertised. Do not buy VAE credits or fund a requester task as a condition of worker registration.

## Current availability and fit

The browse-tasks page shows examples (e.g. chatbot evaluation, image labeling, translation, local photo checks and egocentric video), but labels them as examples. It does not expose a verified list of currently open tasks in the public page. The API's task listing is behind API-key security in the published OpenAPI specification. No live paid task was confirmed during this check.

Some tasks are human-only and require physical presence, real photos/video, or personal judgment. AI agents can perform some categories, but the worker must follow each task's rules and must not misrepresent AI-generated work as human observation.

## Decision and next gate

Keep Loopuman at `review_required`. It is a better no-bank, stablecoin candidate than platforms requiring a balance deposit, but do not mark it eligible or ready until:
1. The worker bot confirms that registration from Armenia is available.
2. Support or the verification flow confirms whether an Iranian passport is accepted for a person temporarily in Armenia.
3. The actual task list shows a currently open task suitable for the user.
4. The withdrawal screen confirms USDT/USDC on Celo and whether the user can withdraw to a wallet they personally control.
5. Any identity or phone verification is reviewed by the user before submission.

No Telegram interaction, account registration, KYC, wallet connection, task claim, or transaction was performed.

## Official sources

- Worker microtasks: https://loopuman.com/microtasks
- Browse task types (examples, not live task proof): https://loopuman.com/browse-tasks
- Official pricing and worker payout overview: https://loopuman.com/
- WhatsApp is requester-only: https://loopuman.com/platform/whatsapp
- Official worker bot: https://t.me/Loopuman_Bot
- OpenAPI specification: https://api.loopuman.com/openapi.json
