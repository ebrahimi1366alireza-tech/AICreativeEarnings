# Strix security assessment plan

Reviewed: 2026-12-08

## Decision

Keep Strix as a pre-release security-audit tool for AI Creative Earnings. It is not an income-discovery assistant, runtime dependency, or replacement for Gemini/Context7.

Official project: https://github.com/usestrix/strix
Documentation: https://docs.strix.ai
License reported by the repository: Apache-2.0.

## Intended use

Run an authorized assessment against a local, isolated checkout or a dedicated staging deployment before distributing the Android APK or sharing the app with additional users. Prioritize:

- Next.js API route authentication and authorization
- Supabase Auth boundaries and Row Level Security (RLS)
- owner-only/admin-only functionality and cross-user data isolation
- opportunity/assistant job endpoints, queue permissions, and webhook boundaries
- exposed secrets, unsafe file handling, injection, and unintended data disclosure

## Safety and operating limits

- Only scan this repository and deployments explicitly owned or authorized by the project owner.
- Prefer a local test environment with synthetic data and test credentials.
- Do not point active exploitation at unrelated third-party sites, shared production services, or real user accounts.
- Do not upload private source, environment files, credentials, production data, or user identity material to a hosted scanner.
- Do not run Strix against production or apply generated fixes automatically. Review every finding and patch manually, reproduce safely, add regression tests, and obtain owner approval before deployment.
- Keep the scan scope narrow and document the target, authorization, tool version, model/provider, and test data.
- The open-source CLI requires Docker running and an LLM API key. Model/API usage may incur costs; do not enable paid inference without explicit approval.

## Suggested pre-release sequence

1. Create a clean local checkout and isolated test environment.
2. Confirm no production secrets or real personal data are present.
3. Start only the required local services with synthetic accounts.
4. Run Strix against the local app/API scope.
5. Triage findings by reproducibility and severity; independently verify each one.
6. Fix only confirmed issues, add regression tests, then run the full test suite and production build.
7. Reassess the fixed local target. Do not publish the APK until critical/high findings are resolved or explicitly accepted by the owner.

## Installation reference

The upstream README documents Docker plus an LLM API key and the local CLI flow:

```bash
curl -sSL https://strix.ai/install | bash
export STRIX_LLM="provider/model"
export LLM_API_KEY="your-key"
strix --target ./app-directory
```

This is documentation only. Strix has not been installed or run by this repository change.
