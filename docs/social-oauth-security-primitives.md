# Social OAuth security primitives

This module provides provider-independent security building blocks for the next OAuth implementation phase.

- OAuth state is HMAC-SHA256 signed, bound to one provider and one authenticated user, and expires after ten minutes.
- PKCE uses a cryptographically random verifier and the S256 challenge method.
- Provider access and refresh tokens can be encrypted with AES-256-GCM. Authenticated additional data binds ciphertext to the user and provider, preventing cross-account or cross-provider substitution.
- Encryption fails closed unless `SOCIAL_TOKEN_ENCRYPTION_KEY` is a base64-encoded 32-byte key. State creation and verification fail closed unless `SOCIAL_OAUTH_STATE_SECRET` is configured with at least 32 bytes.
- These primitives do not themselves create an OAuth connection. A provider callback must validate state, exchange the code server-side, encrypt tokens, store them in a dedicated RLS-protected table, and support revocation before any provider can be marked connected.
- Never place tokens in browser storage, workspace state, logs, analytics, or client responses.

Generate a key outside chat and configure it only as a server-side Vercel environment variable. Never paste it into a conversation or commit it to the repository.
