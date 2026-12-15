# Assistant model configuration

Both the authenticated Next.js advice endpoint and the Supabase queue worker now use the same canonical server-side environment variables:

- `AI_ASSISTANTS_ENABLED=true`
- `AI_MODEL_BASE_URL=https://provider.example/v1`
- `AI_MODEL_API_KEY=...`
- `AI_MODEL_NAME=...`

For backward compatibility, the Next.js endpoint and queue worker also accept the legacy aliases `AI_ASSISTANT_BASE_URL`, `AI_ASSISTANT_API_KEY`, and `AI_ASSISTANT_MODEL`. When both are present, the canonical `AI_MODEL_*` value wins. Never put keys in client-side variables or commit them to Git.

The worker diagnostics report only whether each setting is present, not its value. The primary provider connectivity check uses a read-only `GET /models` catalog request (or Gemini's native `GET /v1beta/models`) to validate authentication and the configured model ID; it does not submit a prompt or consume generation tokens. A successful catalog check does not guarantee available quota or a zero-cost generation. Actual model calls remain separate and require the individual job's explicit external-processing consent, including the visible warning that API usage may consume credits or budget. The isolated Ergo `testErgo` probe still sends a prompt and may consume provider usage. Deterministic assistant stages continue to run without model credentials. Model output is advisory only and cannot override eligibility, rights, quality, delivery, or earnings gates.

## Privacy and consent

External processing requires the global feature switch, configured provider settings, all five saved assistant consents, and explicit consent on the individual job. Only the privacy-filtered brief is sent to the model. Identity, citizenship, residence, passport/KYC, account, wallet, and exact payment information must not be sent. Do not enable paid billing or incur provider charges without explicit budget approval.
