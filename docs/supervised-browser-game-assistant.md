# Supervised browser-game sessions

This adds a controlled way to open and operate a public browser game in the existing temporary cloud desktop. It is a supervised browser-control foundation, **not an autonomous AI player**.

## Start

1. Open the existing private GitHub Codespace for this repository.
2. Run `bash scripts/start-cloud-desktop.sh`.
3. Open forwarded port `6080` in the Ports panel and keep it **Private**.
4. In the Codespace terminal, check the browser:
   ```bash
   node scripts/cloud-game-control.mjs status
   ```
5. Open a public HTTPS browser game that explicitly permits automation:
   ```bash
   node scripts/cloud-game-control.mjs open https://example.org/game
   ```
6. Use permitted keyboard controls or screen coordinates:
   ```bash
   node scripts/cloud-game-control.mjs press ArrowUp
   node scripts/cloud-game-control.mjs click 640 420
   node scripts/cloud-game-control.mjs screenshot game.png
   ```
7. Stop the desktop when finished:
   ```bash
   bash scripts/stop-cloud-desktop.sh
   ```

The Chrome DevTools Protocol endpoint listens on `127.0.0.1:9222` only. Do not forward or expose port 9222. Port 6080 must remain private. Chrome uses a temporary profile that is removed by the stop script.

## Guardrails

- Use only public browser games whose rules explicitly allow automation or bot-assisted play.
- No account sign-in, payment, deposit, wallet connection, CAPTCHA solving, anti-cheat evasion, ad-click farming, fake engagement, or unattended reward farming.
- Do not enter passwords, passport/KYC information, banking details, payment credentials, or wallet secrets in this desktop.
- A game requiring a personal account or identity check must be handled manually by the user, outside this browser-control flow.
- Check the game rules and reward terms before spending time. A displayed reward is not proof of eligibility or withdrawability.
- The controller exposes only a small set of explicit actions (navigate to HTTPS, press a short allowlist of keys, click within the desktop, and capture a screenshot). It does not execute arbitrary JavaScript.

## What is and is not implemented

Implemented:
- temporary Chrome profile inside the existing cloud desktop;
- localhost-only Chrome control endpoint;
- command-line navigation, basic key presses, coordinate clicks, status, and screenshots;
- manual supervision through the private noVNC desktop.

Not implemented:
- autonomous visual reasoning or an LLM deciding game moves;
- automatic game discovery, account login, reward claims, or submissions;
- a persistent game agent running unattended;
- proof that any specific game's automation is permitted or that its rewards are payable.

The current cloud desktop has no new paid dependency and makes no model/API calls. A later autonomous agent would require a separate sandboxed vision/action loop, a tested game-specific policy, explicit user approval, and verified zero-cost inference/hosting before activation.
