# Wallet connection

The account page supports optional, non-custodial connection to an injected wallet provider.

## Supported provider interfaces

- EVM: MetaMask, OKX Wallet, Mises, and other EIP-1193 injected providers.
- Solana: an injected Solana provider exposed by a supported wallet browser.

On Android, open the application inside the wallet's built-in browser so the provider is injected into the page. A normal browser tab may not expose an installed wallet provider.

## Security boundaries

- The user must press the connect button and approve the wallet's own connection prompt.
- The app reads only public account addresses and the EVM chain identifier.
- The app never requests seed phrases, private keys, signatures, message signing, transaction signing, or transfers.
- Only public connection metadata is stored in the current browser's local storage.
- On reload, EVM connection metadata is checked against `eth_accounts`; stale entries are removed.
- Disconnect removes the app's local connection record. The user should also revoke the site permission in the wallet to fully remove provider authorization.
- The existing manual payout address and network settings remain separate from the live wallet connection.

## Not enabled yet

WalletConnect QR/relay is not configured. It requires a project ID from the WalletConnect/Reown developer console and a separately reviewed integration. Do not add a made-up project ID or request private credentials in chat.

A connected wallet does not prove that a marketplace accepts the user's country, identity documents, token, or payout network. It does not confirm any payment or earnings.
