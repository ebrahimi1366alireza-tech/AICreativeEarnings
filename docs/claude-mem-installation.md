# OpenCode + Claude-Mem cloud development environment

Last updated: 2026-12-08 (Asia/Yerevan)

## Current status

**INSTALLED AND VERIFIED**

A persistent Vercel Sandbox named `aicreative-opencode-memory` now hosts the development tools. This is separate from the production Next.js app and Android APK.

- Region: `fra1` (Frankfurt)
- Runtime: Node.js 24
- Resources: 1 vCPU, 2 GiB RAM
- Persistent filesystem snapshots: enabled
- Snapshot retention: one latest snapshot; current snapshot expiry is approximately 30 days after last use
- Session timeout: 20 minutes; resume the named sandbox to continue from its latest snapshot
- Project: the existing AI Creative Earnings Vercel project
- Repository clone: `~/AICreativeEarnings`, branch `main`, origin is the public GitHub repository

## Installed software

- OpenCode CLI: `1.19.6`, installed at `~/.opencode/bin/opencode`
- Claude-Mem: `17.3.0`
- OpenCode plugin: `~/.config/opencode/plugins/claude-mem.js`
- OpenCode config: `~/.config/opencode/opencode.json`
- Claude-Mem database and settings: `~/.claude-mem/`
- Worker: loopback-only at `127.0.0.1:37700`
- Startup helper: `~/.local/bin/start-aicreative-memory.sh`

## Model and privacy configuration

The Claude-Mem observer uses a local OpenAI-compatible bridge on `127.0.0.1:37778`, which invokes OpenCode's `opencode/deepseek-v4.1-flash-free` model. No Anthropic key, Gemini key, OpenRouter key, CMEM Pro account, or paid trial was configured.

- Cloud Sync: OFF
- Anonymous telemetry: DISABLED
- Quota fallback: OFF (it will not silently switch to a paid provider)
- The bridge binds only to loopback; neither the bridge nor the Claude-Mem worker is exposed as a public port.
- Do not store passwords, OAuth tokens, cookies, OTPs, seed phrases, wallet secrets, identity documents, KYC files, or private payment records in this memory store.
- The selected free model may have rate limits or availability changes; if it becomes unavailable, memory generation pauses rather than falling back to a paid provider.

## Verification performed

- `opencode --version` returned `1.19.6`.
- `npx claude-mem doctor` reports all required checks passed, the worker healthy, and the OpenAI-compatible observer provider configured.
- A harmless test fact was saved in one OpenCode session and recalled in a second session.
- The sandbox was stopped, snapshotted, resumed under a new session ID, and the same test fact was successfully recalled afterward. This verifies that the filesystem/database and memory survive sandbox restarts.
- Telemetry was disabled and Cloud Sync remained off.

This verifies OpenCode + Claude-Mem within the persistent cloud development environment. It does NOT mean ChatGPT's own conversation memory is automatically connected to Claude-Mem. The sandbox session was stopped after verification to avoid leaving compute running; the filesystem and database were snapshotted and remain resumable.

## Resume procedure

When the named sandbox is stopped, resume it through the Vercel Sandbox control plane, then run:

```bash
~/.local/bin/start-aicreative-memory.sh
cd ~/AICreativeEarnings
opencode
```

The startup helper restarts the local inference bridge and Claude-Mem worker. Processes do not survive a stopped sandbox session, but the files and SQLite database are restored from the latest snapshot.

## GitHub access boundary

The repository was cloned successfully over its public HTTPS URL. No GitHub CLI credential was added to this sandbox, so direct `git push` from OpenCode is not configured yet. Repository changes can still be committed through the connected GitHub integration; direct OpenCode pushes would require a separate GitHub authorization.

## Upstream references

- https://github.com/thedotmack/claude-mem
- https://github.com/thedotmack/claude-mem/blob/main/docs/public/platform-integration.mdx
- https://github.com/thedotmack/claude-mem/blob/main/docs/public/introduction.mdx
- https://vercel.com/changelog/sandbox-persistence-is-now-ga
- https://vercel.com/pricing
