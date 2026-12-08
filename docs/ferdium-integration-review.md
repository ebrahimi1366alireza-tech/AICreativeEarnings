# Ferdium integration review

Reviewed: 2026-12-08

## Decision

**Do not embed Ferdium or its Recipes into AI Creative Earnings at this stage.** Keep Ferdium as an optional desktop companion for the user's own multi-account messaging workflow. Reuse its architectural ideas only where independently useful; do not import its recipe runtime or execute community recipes inside the app.

## Official repositories

- App: https://github.com/ferdium/ferdium-app
- Recipes: https://github.com/ferdium/ferdium-recipes
- Server: https://github.com/ferdium/ferdium-server

## What the code actually does

- Ferdium is a desktop Electron application. Its app package declares Electron as the runtime and its release targets are desktop platforms.
- A Ferdium Recipe is a Node module with metadata and optional `index.js` / `webview.js` scripts. The recipe is initialized in Ferdium's service WebView and has access to Electron/Node-oriented APIs.
- Recipes mainly adapt existing web services for Ferdium: service URL/configuration, unread badges, dialog titles, notifications, dark mode and related UI behavior. They are not a general social publishing API, OAuth provider, or portable mobile SDK.
- The recipes repository declares MIT. The Ferdium app package declares Apache-2.0. Any future reuse must preserve the applicable notices and check individual recipe files for their own license/third-party terms.

## Fit against our app

Our app is Next.js 15 / React 19 / Capacitor 8, targeting a web app and Android APK. Its social-account feature already has provider-specific server-side OAuth adapters for Instagram, Facebook, YouTube, Discord, X, TikTok, LinkedIn, Reddit and Pinterest, with encrypted server-side token storage and user-bound OAuth state.

The current social OAuth implementation is identity/read-oriented. It does not grant publishing or engagement permissions. Production connections still require provider developer credentials, exact callback registration, required provider approvals/scopes, and a successful real-account test.

Ferdium Recipes are not drop-in compatible because they assume Ferdium's Electron host and service WebView lifecycle. Importing their scripts into Next.js/Capacitor would either fail or require a new compatibility/security layer. Embedding the entire Ferdium Electron app would also be a poor fit for the Android APK and would duplicate account/session management.

## Useful ideas to retain

1. A unified service directory and per-service connection status.
2. Per-service settings and clear permission visibility.
3. Unread/notification summaries only when supported by an official provider API or user-approved integration.
4. Workspace grouping as a UI concept, not as a dependency on Ferdium.

## Security and product boundaries

- Do not scrape social sites or inject Ferdium recipe scripts into user sessions.
- Do not copy cookies, passwords, OTPs, or session tokens from Ferdium/Chrome into our app.
- Do not treat a connected identity as permission to publish, follow, like, comment, or message.
- Keep every write action behind provider-approved scopes and immediate user approval.
- Prefer official provider APIs over DOM selectors and community webview scripts.

## Next practical action

Continue with our existing Social Account Connections and OAuth implementation. The next real blocker is provider developer-app configuration and real-account OAuth verification, not the absence of a Ferdium-style wrapper. Ferdium can remain a separately recommended desktop utility; no Ferdium code or runtime has been added to production dependencies.
