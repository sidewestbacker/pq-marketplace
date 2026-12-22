# POST QUANTUM MARKETPLACE

Telegram Mini App and bot backend for [@YourMarketBot](https://t.me/YourMarketBot), with listing posts to [@your_marketplace](https://t.me/your_marketplace).

Default language is Polish, with a PL / EN / DE / RU / UA switcher. The first visit follows Telegram `language_code` or the browser language. Listings are physical products organized by region and city. City sales groups, PQ escrow, the 10% fee to `admin@bey.cash`, and POST QUANTUM MINT are part of the live marketplace. Buyers send payment manually: 90% to the seller Bey Wallet or Solana wallet, and the 10% fee to `admin@bey.cash`. Prices are shown in sats with EUR, USD, and PLN equivalents. Cashu from this mint can also fund an order.

The administrator panel is for verified Telegram user `@admin` (`<YOUR_TELEGRAM_ID>`). A web nickname never grants admin access. On the web, unlock the panel with a 6-digit code sent by `@YourMarketBot`, or with `ADMIN_ACCESS_TOKEN`. The admin can inspect customer Solana wallets, freeze them, and manage the `PQM` token. `100,000` PQM is the minimum to qualify as a holder and appear on the public leaderboard. Total PQM is the internal balance plus the Solana SPL balance. The PQM token on Solana is coming soon for purchase.

## Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000. Visitors can browse listings, communities, and the leaderboard without signing in. An account is created only after a verified Telegram login: Mini App `initData`, the Telegram Login Widget, or a one-time `@YourMarketBot` login link. The first login provisions that account's Solana wallet. The Solana secret is encrypted at rest with AES-256-GCM and is never returned by the API, shown in the UI, or sent over Telegram.

## Environment

Copy `.env.example` to `.env.local` and configure your own values. Never commit `.env` or real secrets.

Read at runtime, never committed:

- `TELEGRAM_BOT_TOKEN` — bot token for @YourMarketBot
- `TELEGRAM_GROUP_CHAT_ID` (or `TELEGRAM_CHAT_ID`) — Telegram group/channel chat ID for auto-posting listings
- `TELEGRAM_WEBHOOK_SECRET` — required before the webhook accepts updates
- `TELEGRAM_ADMIN_IDS` — comma-separated Telegram numeric user IDs allowed to access the admin panel
- `ADMIN_ACCESS_TOKEN` — optional token that unlocks the web administrator panel
- `SOLANA_RPC_URL` — optional Solana RPC, fallback `https://api.mainnet-beta.solana.com`
- `PQM_SOLANA_MINT` — optional Solana SPL mint; the admin panel can also store it
- `WALLET_ENCRYPTION_KEY` — required in production; 32-byte hex or base64 key used to encrypt custodial wallet secrets with AES-256-GCM. The published app refuses to create wallets when this value is missing.
- `DATABASE_URL` — set by the host when the app is published with Postgres

Without the bot token, listings stay in the database and group publishing is skipped.

## Bot setup

After the token and webhook secret are available, open the Mini App from Telegram, go to Profile, and use the bot panel to register `/api/telegram/webhook`, set the menu button, and send a test post.
