# Optional five-assistant model reviews

The worker supports five separate, server-side OpenAI-compatible model calls. The model is **disabled by default**. The existing deterministic checks remain authoritative even after model activation.

## Configure a provider

In the Supabase Dashboard, open the project's Edge Function secrets/settings for `assistant-jobs-worker` and add:

- `AI_ASSISTANTS_ENABLED` = `true`
- `AI_MODEL_API_KEY` = the provider API key (secret; never put it in Git, browser code, or chat)
- `AI_MODEL_NAME` = an exact model ID currently enabled for the provider account
- `AI_MODEL_BASE_URL` = `https://generativelanguage.googleapis.com/v1beta/openai/` for Google's Gemini OpenAI-compatible endpoint

Redeploy the Edge Function after changing secrets if the dashboard does not apply them automatically. Do not enable the model until the provider account, current free quota, region availability, and data-use terms have been checked. A free tier may have rate limits and may change.

## Privacy and safety

The five calls are separate and advisory-only. The following are deliberately excluded from model requests: nationality, residence, passport and personal KYC details, account identifiers, client/order identifiers, exact financial amounts, wallet addresses, transaction IDs and payment evidence.

The model has no web-browsing tool in this integration. It cannot verify opportunity pages, platform rules, KYC, country eligibility, licensing, delivered files, or received payments. Its output must never override the rules-based eligibility, rights, quality, delivery, or payment gates. No registration, purchase, upload, message, wallet connection, or client delivery is performed.
