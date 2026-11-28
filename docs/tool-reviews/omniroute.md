# OmniRoute review: free Claude access and model routing

- Reviewed: 2026-11-28
- Upstream: https://github.com/cheaper-inference/OmniRoute
- Upstream license: MIT (verify the license at the exact release before deployment)
- Decision: **candidate for a controlled, isolated evaluation; not approved as a production dependency yet.**
- Project priority: supporting infrastructure for AI Creative Earnings. It does not replace the app's opportunity, job-search, crypto, or creative-work modules.

## What OmniRoute actually provides

OmniRoute is a self-hosted AI gateway/router. Its upstream README advertises a large provider catalogue, a single OpenAI-compatible endpoint, routing strategies, and automatic fallback. The free-tier guide explicitly says users must bring their own eligible provider accounts: OmniRoute aggregates third-party access; it does not issue free tokens or make paid models free.

The upstream README currently states approximately 90M recurring/free tokens per month when shared pools are counted once, while a larger headline figure includes ended offers and duplicate/catalog rows. These are upstream estimates, not a guaranteed allowance for this project. Provider availability, quota, country access, authentication, and terms can change.

## Claude-specific paths found in upstream documentation

### 1. Claude Code OAuth (claude provider)

- Uses an authenticated Claude Code subscription OAuth connection, or a setup token where supported.
- It is not an anonymous/free Claude API endpoint.
- A Claude subscription, applicable usage limits, and Anthropic's current terms govern access. Third-party routing may trigger extra-usage billing or restrictions on some accounts.
- Upstream documentation describes request transformations that add Claude Code identity/billing markers and may alter third-party agent prompts. This can affect OpenCode compatibility and must be tested before relying on it.
- Do not treat this path as free unless the account's current plan, quota, and billing behavior have been checked directly.

### 2. Claude Web (claude-web provider)

- Uses an authenticated claude.ai browser session/cookie, not an Anthropic API key.
- This is not a free-token grant from OmniRoute. It consumes access under the user's Claude Web account and is subject to that account's limits.
- Cookie/session handling is sensitive. Never put session cookies in Git, app code, logs, shared agent context, or this repository.
- Before any test, review Anthropic's current terms and the upstream provider implementation. Do not use this path to evade API billing, rate limits, access controls, or provider restrictions. No production use is approved by this review.

### 3. Kiro AI (Claude-family models)

- The upstream free-tier guide lists Kiro AI with Claude Sonnet 4.5 and Haiku 4.5 among its models and estimates a shared monthly quota.
- Critically, the same upstream guide marks Kiro's terms-of-service status as **avoid**. OmniRoute says providers with this flag, including Kiro, are excluded from automatic routing by default.
- Therefore Kiro is **not an approved route** for this project unless its current official terms are independently reviewed and the flag is resolved by the upstream maintainer. Do not bypass the warning or force-enable it.

## Safe conclusion

There is no verified basis to claim that OmniRoute makes official Claude API access free. It may route requests through an existing eligible Claude subscription/session, but that is different from free API usage and may be subject to plan limits, extra usage charges, or terms restrictions.

For genuinely free inference, use providers whose own current terms explicitly permit the intended third-party/API use. Route to free alternative models (for example, eligible Gemini, Groq, GitHub Models, or other currently verified free tiers) and use automatic fallback. Do not label those alternatives as Claude.

## Proposed evaluation for AI Creative Earnings

1. Keep OpenCode as the primary coding agent. Do not replace the current FCC/OpenCode setup.
2. Evaluate OmniRoute in a separate Codespaces branch or disposable environment, not in the production app or main runtime.
3. Inspect the exact release, license, install scripts, network exposure, authentication, data logging, and provider metadata before installation.
4. Do not enable Kiro while its upstream ToS flag is avoid.
5. Do not connect Claude Web cookies or Claude Code OAuth until the account-specific billing/usage and current Anthropic terms have been checked.
6. First connect only explicitly permitted free providers, with paid providers disabled and no payment method added.
7. Test OpenCode using non-sensitive sample prompts. Confirm selected provider/model, fallback behavior, rate limits, logs, and that no request can silently route to a paid provider.
8. Record actual quota and cost observations. Stop if a provider requests a card, paid credit, subscription, or unclear authorization.
9. Do not store API keys, OAuth tokens, cookies, passwords, OTPs, or wallet secrets in this repository. Keep credentials in the user's private local/Codespaces secret store only.

## Current status

**Documentation only / not installed / not connected / not tested in Codespaces.** No provider account has been created, no credentials have been added, and no production configuration has been changed.

## Upstream references

- https://github.com/cheaper-inference/OmniRoute
- https://github.com/cheaper-inference/OmniRoute/blob/main/docs/getting-started/FREE-TIERS-GUIDE.md
- https://github.com/cheaper-inference/OmniRoute/blob/main/docs/providers/CLAUDE_CODE.md
- https://github.com/cheaper-inference/OmniRoute/blob/main/docs/providers/CLAUDE_WEB.md
