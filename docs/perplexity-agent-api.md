# Perplexity Agent API

This project exposes a server-side, web-grounded answer endpoint at `POST /api/assistants/perplexity`.

## Configuration

Set `PERPLEXITY_API_KEY` as a server-side environment secret in the deployment environment (for example, Vercel Project Settings → Environment Variables). Never use a `NEXT_PUBLIC_` prefix, expose the value to browser code, commit it, or paste it into chat.

For local development, add it to an untracked `.env.local` file. Do not commit that file.

The endpoint returns HTTP 503 until the secret is configured. The key can be created in the [Perplexity API Console](https://console.perplexity.ai).

## Request

The endpoint requires an authenticated Supabase session and explicit per-request consent before sending the question to Perplexity.

```bash
curl -X POST http://localhost:3000/api/assistants/perplexity \
  -H 'Content-Type: application/json' \
  -b 'creativeops_supabase_access=<your-session-cookie>' \
  -d '{"question":"Find current paid AI image and video freelance briefs with official source links.","allowExternalProcessing":true}'
```

The API key is read only from `PERPLEXITY_API_KEY`. The endpoint uses the official TypeScript SDK, the Agent API's `low` effort level, and the explicit `web_search` tool. This is intentionally cost-conscious; Perplexity bills model tokens and tool calls separately.

The endpoint returns the answer, source URLs, and reported request cost when available. It is advisory only: it does not verify the user's eligibility, KYC, payout route, escrow, or payment, and it cannot apply for work or perform financial actions.

## Smoke test

After setting the secret in the server environment, make one authenticated request as shown above. A successful provider request returns HTTP 200. HTTP 401 from Perplexity indicates an API-key/authentication problem; HTTP 429 indicates rate limiting. The route forwards `Retry-After` when available and does not automatically retry paid requests.

Never print the API key. To check presence only:

```bash
test -n "$PERPLEXITY_API_KEY" && echo "PERPLEXITY_API_KEY is set" || echo "PERPLEXITY_API_KEY is not set"
```
