# Assistant model configuration

Both the authenticated Next.js advice endpoint and the Supabase queue worker now use the same canonical server-side environment variables:

- `AI_ASSISTANTS_ENABLED=true`
- `AI_MODEL_FREE_TIER_CONFIRMED=true` only after verifying an actually free provider tier, or `AI_MODEL_PAID_USAGE_APPROVED=true` only after explicit user approval. The worker fails closed when neither is true.
- `AI_MODEL_BASE_URL=https://provider.example/v1`
- `AI_MODEL_API_KEY=...`
- `AI_MODEL_NAME=...`

For backward compatibility, the Next.js endpoint and queue worker also accept the legacy aliases `AI_ASSISTANT_BASE_URL`, `AI_ASSISTANT_API_KEY`, and `AI_ASSISTANT_MODEL`. When both are present, the canonical `AI_MODEL_*` value wins. Never put keys in client-side variables or commit them to Git.

The worker diagnostics report only whether each setting is present, not its value. The primary provider connectivity check uses a read-only `GET /models` catalog request (or Gemini's native `GET /v1beta/models`) to validate authentication and the configured model ID; it does not submit a prompt or consume generation tokens. A successful catalog check does not guarantee available quota or a zero-cost generation. Actual model calls require both a matching server-side free-tier confirmation or paid-usage approval flag and the individual job's explicit external-processing consent, including the visible warning that API usage may consume credits or budget. Image and Ergo providers have separate `AI_IMAGE_*` and `ERGO_MODEL_*` authorization flags. The worker fails closed when those flags are absent. The isolated Ergo `testErgo` probe still sends a prompt and may consume provider usage. Deterministic assistant stages continue to run without model credentials. Model output is advisory only and cannot override eligibility, rights, quality, delivery, or earnings gates.

## Privacy and consent

External processing requires the global feature switch, configured provider settings, all five saved assistant consents, and explicit consent on the individual job. Only the privacy-filtered brief is sent to the model. Identity, citizenship, residence, passport/KYC, account, wallet, and exact payment information must not be sent. Do not enable paid billing or incur provider charges without explicit budget approval. Free-tier flags must not be set until the provider account and current quota are verified.
