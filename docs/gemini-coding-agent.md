# Gemini coding agent

The repository now includes an approval-gated Gemini CLI coding agent using Google's official GitHub Action. This is the separate GitHub/repository development agent. It does not replace the five in-app assistants, which continue to run their own deterministic opportunity, production, quality, delivery, and earnings stages.

## Activation boundary

These workflow files are on this pull-request branch. They become available only after the pull request is reviewed and merged into the default branch. They also require the one-time `GEMINI_API_KEY` secret below. Neither this branch nor the workflow changes have been deployed to the live app.

## One-time setup

1. In Google AI Studio, create a Gemini API key: https://aistudio.google.com/apikey
2. In this GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Name the secret exactly `GEMINI_API_KEY`. Paste the key into GitHub's secret field. Never put it in a commit, issue, pull-request comment, or ChatGPT message.
4. In **Settings → Actions → General → Workflow permissions**, enable the repository option that allows GitHub Actions to create pull requests. The workflow token is still limited by the explicit permissions in each workflow.
5. Keep billing disabled if the intention is to use the Free tier. The workflow selects `gemini-3.5-flash-lite`, which Google's current pricing page lists as free of charge on the Free tier. Actual project quotas are account-specific and must be checked in AI Studio.

## Use

On an issue or pull request, post a comment:

```text
@gemini-cli Review the assistant worker and propose the safest next implementation step.
```

The agent runs in planning mode only. It can read the repository and post a plan, but it cannot change files in this stage.

After reviewing the exact plan comment posted by `github-actions[bot]`, approve only that unchanged comment by replying with its numeric comment ID or its exact GitHub comment URL:

```text
@gemini-cli /approve <exact-plan-comment-URL-or-ID>
```

Before the model receives write-capable tools, a separate workflow step verifies that the referenced comment was posted by `github-actions[bot]`, belongs to this exact issue/PR, predates the approval, has not been edited, and contains the expected plan structure. The verified comment is written to a runner-local approval artifact. Missing, malformed, edited, or mismatched plans stop the workflow. Approved code changes are made on a new branch and submitted as a pull request. The workflow does not merge or deploy.

Only comments authored by the repository owner account are accepted by the workflow. Other users cannot trigger this agent.

## Privacy and cost

- The model key is read from the GitHub Actions secret and is never written to the repository.
- The workflow sends repository code and the task comment to Google Gemini. Do not include passwords, API keys, personal identity documents, private customer data, wallet secrets, or other sensitive information in the task.
- Google's Free-tier terms state that submitted inputs and outputs may be used to improve its products. Use this agent only for public/non-sensitive project material unless the data-use terms are acceptable.
- Free-tier quotas can change and are specific to the Google AI Studio project. A quota limit may pause the workflow. The workflow does not intentionally fall back to a paid model.
- The workflow uses read-only GitHub tools during planning. After explicit approval of a specific plan, its GitHub tool allowlist is limited to branch creation, file create/update, pull-request creation, and necessary reads. It does not have merge, deployment, or direct push-to-main tools.

## Official references

- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Gemini API supported regions](https://ai.google.dev/gemini-api/docs/available-regions)
- [Gemini API rate limits](https://aistudio.google.com/docs/rate-limits)
- [Google Gemini CLI GitHub Action](https://github.com/google-github-actions/run-gemini-cli)
- [Gemini CLI approval-gated assistant example](https://github.com/google-github-actions/run-gemini-cli/tree/main/examples/workflows/gemini-assistant)
