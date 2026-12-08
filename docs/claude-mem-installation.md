# Claude-Mem installation for the project development environment

## Important scope

Claude-Mem is a local developer-agent memory service. It is not installed by adding a dependency to the Next.js app, and it must not be bundled into the Android APK or deployed to Vercel. Its installer writes to the machine's user configuration and starts a local worker. The GitHub connector cannot run that installer on the user's OpenCode machine.

Upstream confirms native OpenCode installation is supported (OpenCode 1.3.4+ and OpenCode 2):
https://github.com/thedotmack/claude-mem
https://github.com/thedotmack/claude-mem/blob/main/docs/public/platform-integration.mdx

## Install command

Run this in the terminal on the same computer/user account where OpenCode is installed:

```bash
npx claude-mem install --ide opencode
```

Then restart OpenCode. Do not use `npm install -g claude-mem` for setup: upstream says that installs only the SDK/library and does not register hooks or start the worker.

## Privacy defaults to review

- Memory is stored locally under `~/.claude-mem` by default.
- Cloud sync is opt-in; leave it off for this project unless separately approved.
- Anonymous usage analytics are on by default upstream. Disable them after installation with:

```bash
npx claude-mem telemetry disable
```

- Do not enable a hosted observer or start a paid trial. If the installer presents provider or online-account choices, choose a local/private option only if the current installer explicitly offers one; otherwise stop and review the prompt rather than accepting a paid/cloud option.
- Never store API keys, passwords, OAuth tokens, cookies, OTPs, seed phrases, wallet secrets, identity documents, KYC files, or user opportunity/payment records in Claude-Mem.

## Verify

After installation, run:

```bash
npx claude-mem doctor
```

Confirm that the OpenCode integration is detected and the worker is healthy. This verifies local setup only; it does not prove ChatGPT itself can automatically read this memory. Claude-Mem captures and recalls context for supported coding agents such as OpenCode.

## Current status

**NOT INSTALLED.** No shell/terminal access to the user's OpenCode host is available through the connected GitHub repository. A repository commit alone cannot install a per-user local service. Do not claim installation until the command has been run on that host and `doctor` passes.

## Upstream references

- https://github.com/thedotmack/claude-mem
- https://github.com/thedotmack/claude-mem/blob/main/docs/public/platform-integration.mdx
- https://github.com/thedotmack/claude-mem/blob/main/docs/public/introduction.mdx
## Owner environment clarification (2026-12-08)

The owner currently works from an Android phone and GitHub's web/mobile interface. They have not installed or registered for OpenCode, and there is no known persistent OpenCode host or terminal attached to this repository. Therefore:

- Do not tell the owner to paste the install command into GitHub, a browser address bar, or the Android app.
- Do not create a Vercel desktop or other billable/temporary runtime just to claim installation. A temporary runner would lose its local worker/config when it is destroyed and would not provide persistent memory to the owner's workflow.
- Do not add the Claude-Mem npm package to the Next.js app or Android APK; it is a developer-agent service, not an application dependency.
- Revisit installation only if a persistent OpenCode/Codex development runtime is provisioned and authorized. Then install and verify Claude-Mem on that runtime, not in the web app deployment.

**Current result: NOT INSTALLED; no persistent compatible host is available.**
