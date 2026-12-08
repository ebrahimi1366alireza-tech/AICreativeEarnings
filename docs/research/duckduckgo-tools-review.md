# DuckDuckGo tooling review

Reviewed: 2026-12-08

Purpose: assess whether the supplied DuckDuckGo-related repositories can support AI Creative Earnings.

## Keep as useful references

### 1. Official DuckDuckGo Android app
- Repository: https://github.com/duckduckgo/Android
- Organization: https://github.com/duckduckgo
- Status: official DuckDuckGo Android browser source.
- Potential use in this project: a reference for Android browser behavior and a possible manual research/browser option when checking opportunity websites.
- Limitation: this is an Android browser application, not an LLM API, inference gateway, or automated opportunity-discovery backend.
- Decision: keep as a reference only; do not integrate it into the app's AI assistant runtime.

### 2. GitHub duck-ai topic
- Topic: https://github.com/topics/duck-ai
- Potential use: discovery index for finding and reviewing community projects related to DuckDuckGo AI.
- Limitation: a topic page is an aggregation of independent repositories, not a single maintained product. Each repository must be audited separately for maintenance, license, security, terms, and commercial suitability.
- Decision: keep as a research source only; do not treat listed projects as trusted dependencies.

## Reviewed but not approved for production

### Duck2api
- Repository: https://github.com/aurora-develop/Duck2api
- The repository page reports that it was archived on 2025-04-15 and is read-only.
- It exposes unofficial DuckDuckGo AI functionality through an API-compatible interface.
- Risks: archived maintenance status, unofficial upstream dependency, and uncertain service continuity/terms.
- Decision: do not use in production and do not send private user or project data to it. An isolated disposable test would require a separate security and terms review.

### Python duckai
- Package: https://pypi.org/project/duckai/
- The reviewed package metadata lists version 0.3.1 (2025-04-12).
- The project describes a 1-request-per-15-seconds rate limit and says it is not affiliated with DuckDuckGo; its disclaimer says it is for educational purposes and not intended for commercial use or terms-of-service violations.
- Decision: do not use for commercial production workloads or as a backend for the five assistants.

## Project decision
- Keep Gemini as the current primary model/provider for the five AI assistants.
- No provider switch, dependency addition, secret, API key, or runtime integration is authorized by this review.
- The official Android repository and the duck-ai topic are retained only as research references.
- Reassess alternatives only after checking active maintenance, official API access, commercial-use terms, privacy/security, rate limits, and operational reliability.
