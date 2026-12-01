# n8n: Official Repository and Project Evaluation

## Official project

- Product: n8n workflow automation
- Official GitHub repository: https://github.com/n8n-io/n8n
- Official website: https://n8n.io/
- Official documentation: https://docs.n8n.io/
- Repository owner: `n8n-io`
- Default upstream branch: `master`
- Repository description: fair-code workflow automation platform with native AI capabilities; visual workflows plus custom code; self-hosted or cloud; integrations.

## Why it may help AI Creative Earnings

n8n is a candidate orchestration layer, not a replacement for the Next.js application, Supabase database, or the five existing assistant stages.

Potential internal workflows:
1. Opportunity intake and normalization from approved sources.
2. Triggering eligibility/triage checks and routing uncertain cases for human review.
3. Coordinating Creative Producer and Quality Reviewer steps.
4. Tracking delivery events and notifying the Delivery Assistant.
5. Reconciling payment evidence and sending records to Earnings Auditor.
6. Scheduled maintenance, retry handling, alerts, and operational reporting.

The application and Supabase remain the source of truth. Any n8n workflow that reads or writes application data must use narrowly scoped credentials, server-side authorization, idempotency, audit logs, and explicit human approval for consequential actions.

## Status

**Saved for evaluation only. Not installed, deployed, or connected.**

No n8n source code, container image, dependency, credential, or workflow has been added to the application. No cloud resource or paid service has been created.

Recommended timing: evaluate after the current Playwright/CI work is stable. First test a small internal-only workflow using a genuinely free host/runtime; do not assume Codespaces is an always-on host.

## Licensing warning

n8n describes itself as fair-code and distributes its main community source under the Sustainable Use License, with separate Enterprise-licensed components. It is not OSI-approved open source.

Before adopting it in a commercial product, confirm the exact usage model against the current official license terms:
- Internal workflows operated by the project team may fit the community license.
- Offering customers access to an n8n editor or letting customers configure/build workflows can require a commercial agreement.
- Hosting n8n as a service, white-labeling it, or exposing workflow-building functionality may require a commercial license.

Official license references:
- https://github.com/n8n-io/n8n/blob/master/LICENSE.md
- https://docs.n8n.io/sustainable-use-license/
- https://support.n8n.io/article/can-i-use-your-license-for-your-use-case

Do not copy n8n source into this repository or expose n8n's workflow editor to end users without a separate license review.

## Security and implementation requirements

- Keep n8n credentials out of Git, client-side code, logs, and workflow exports.
- Prefer a dedicated service identity with minimum database/API permissions.
- Do not give workflows unrestricted Supabase service-role credentials.
- Validate webhook signatures/tokens and restrict inbound network access.
- Require human approval for account changes, external submissions, financial actions, wallet operations, and irreversible actions.
- Make retries idempotent to prevent duplicate opportunities, orders, or payment records.
- Record workflow execution IDs and outcomes for auditability.
- Do not trigger paid LLM inference unless separately authorized.
- Do not deploy or create paid infrastructure without explicit user approval.

## Decision

Keep n8n as a **candidate for internal workflow orchestration**. Reassess after the current project CI is green and a no-cost, persistent hosting option is verified. It is not a prerequisite for launching the first revenue path.
