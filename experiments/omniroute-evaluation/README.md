# OmniRoute isolated evaluation (Codespaces)

Status: **prepared on an isolated branch; runtime test not yet executed**.

Branch: `experiment/omniroute-evaluation`
Upstream: https://github.com/cheaper-inference/OmniRoute

## Safety boundaries

- This experiment is separate from the production app. Do not merge it into `main` until reviewed.
- Do not add provider credentials, OAuth tokens, cookies, passwords, OTPs, or wallet secrets to Git.
- Do not connect Claude Web cookies, Claude Code OAuth, or Kiro during the first smoke test.
- Kiro is marked `avoid` in OmniRoute's own free-tier guide. Do not override that warning.
- Do not add a payment method or enable paid providers. If the UI offers a paid route, leave it disabled.
- Bind access to the Codespaces loopback/local forwarded port only; do not expose the gateway publicly.
- Use synthetic, non-sensitive prompts only.

## Upstream runtime requirements

The upstream README documents npm installation with Node.js `>=22.22.2 <23` or `>=24 <27`:

```bash
node --version
npm --version
npm install -g omniroute
omniroute
```

Open the forwarded port `20128` in Codespaces. Keep the port private. The dashboard is expected at `http://localhost:20128`.

## First smoke test (no provider credentials)

1. Confirm the dashboard loads and inspect the provider catalogue and ToS/risk metadata.
2. Do not connect any account yet.
3. Check that API key creation is local to the gateway and does not create an upstream provider account.
4. Do not send a completion request until an explicitly permitted free provider has been selected and its current terms/quota verified.
5. If there is no eligible provider without credentials, record that as expected; installation alone does not provide inference.

## Free-provider test (only after manual eligibility review)

1. Select one provider whose current official terms permit third-party API/gateway use and whose free tier does not require payment details.
2. Connect only that provider's API key using the dashboard. Keep the key in the private Codespaces secret store or provider form; never commit it.
3. Create an OmniRoute gateway key in Dashboard → API Keys. Store it as a Codespaces secret, not in the repository.
4. Send a short synthetic prompt using `model: auto` or the exact verified free model ID. Do not configure any paid fallback target.
5. Record provider/model, quota/rate-limit behavior, response success, and whether logs contain prompts or credentials.

Example request (replace placeholders locally; never commit real values):

```bash
curl http://localhost:20128/v1/chat/completions \
  -H "Authorization: Bearer $OMNIROUTE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"auto","messages":[{"role":"user","content":"Reply with exactly: OMNIROUTE_SMOKE_TEST_OK"}]}'
```

## OpenCode integration test

Only after the free-provider request succeeds, configure a temporary OpenCode profile to use the local OpenAI-compatible endpoint `http://localhost:20128/v1` and the OmniRoute gateway key. Do not overwrite the user's existing OpenCode configuration. Keep the test profile separate and remove it after testing.

Test a trivial prompt first. Verify the selected upstream provider/model in OmniRoute logs/dashboard. Confirm that no paid provider is eligible as a fallback.

## Claude-specific verdict

- Claude Code OAuth is an authenticated subscription route, not a free Claude API endpoint. Do not connect it unless the account's own plan and usage terms explicitly permit this use and no extra-usage billing can occur.
- Claude Web uses an authenticated claude.ai session/cookie. Do not use this in the initial experiment; session cookies are highly sensitive and this is not an OmniRoute-granted free tier.
- Kiro offers Claude-family models in the upstream catalogue, but its ToS metadata is `avoid`; it is excluded from automatic routing by default. This project must not force-enable it.
- Free Gemini/Groq/GitHub Models or other verified free providers are alternative models, not Claude.

## Completion checklist

- [ ] Codespaces runtime available and Node version meets upstream requirement
- [ ] OmniRoute installed in the isolated Codespace only
- [ ] Dashboard reachable on private forwarded port
- [ ] Provider ToS and region eligibility reviewed
- [ ] One permitted free provider connected (no card/payment details)
- [ ] Synthetic completion request succeeds
- [ ] No paid provider/fallback enabled
- [ ] OpenCode temporary profile works without changing existing profile
- [ ] Logs, privacy, and quota behavior reviewed
- [ ] Clean uninstall / Codespace removal documented

## Upstream references

- https://github.com/cheaper-inference/OmniRoute
- https://github.com/cheaper-inference/OmniRoute/blob/main/docs/getting-started/FREE-TIERS-GUIDE.md
- https://github.com/cheaper-inference/OmniRoute/blob/main/docs/providers/CLAUDE_CODE.md
- https://github.com/cheaper-inference/OmniRoute/blob/main/docs/providers/CLAUDE_WEB.md

Note: this document prepares the experiment; it is not evidence that OmniRoute has been installed or executed.
