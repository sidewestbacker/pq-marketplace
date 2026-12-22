# Post Quantum Marketplace

Minimalist, privacy-first peer-to-peer marketplace for **physical goods only**, organized by **worldwide Regions and Cities** — powered by **Live Solana Mainnet Escrow**, **Bey Wallet / Lightning**, **Cashu PQ Mint**, and **Telegram Mini App**.

- **Live App:** [https://pq-marketplace.netlify.app](https://pq-marketplace.netlify.app)
- **Creator on X:** [https://x.com/sidewestbacker](https://x.com/sidewestbacker)
- **Official Repository:** [https://github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)

---

## Documentation & Whitepapers

- [Whitepaper (English)](./docs/WHITEPAPER.md)
- [Whitepaper (Deutsch)](./docs/WHITEPAPER_DE.md)
- [Whitepaper (Polski)](./docs/WHITEPAPER_PL.md)
- [Roadmap (4 Phases)](./docs/ROADMAP.md)

## Key Features

- **Physical-Only Local Commerce:** Zero legacy categories — browse and list directly by Region and City.
- **5 Languages:** German (`DE` default), Polish (`PL`), English (`EN`), Russian (`RU`), Ukrainian (`UA`) with SVG flags.
- **Live Solana Mainnet Escrow:** Unique order reference + memo verification, atomic **88% Seller / 10% Commission / 2% Development Fund** on-chain release, on-chain refunds, and Solscan proof links.
- **Bey Wallet, Lightning & Cashu PQ Mint:** Full multi-rail settlement support.
- **RBAC Admin Panel:** Escrow Console, Fee Vault, Wallets, Communities, Listings, and PQM Leaderboard management.
- **Netlify DB (Postgres):** Automatic SQL migrations and serverless deployment via `@netlify/database`.

## Roadmap Summary

1. **Phase 1 (Live):** Physical-only Region/City Marketplace, 5 languages, Telegram Mini App, Live Solana Escrow (88/10/2), Admin Panel & Netlify DB.
2. **Phase 2 (In Progress):** City Sales Communities expansion, dispute analytics, merchant reputation & verified local hubs.
3. **Phase 3 (Upcoming):** PQM SPL Token on Solana Devnet → Mainnet, 100,000 PQM Leaderboard tiers, community governance.
4. **Phase 4 (Long-Term):** Cross-city fulfillment network, open developer SDK & community-run mints.

Read the full roadmap in [docs/ROADMAP.md](./docs/ROADMAP.md).

## Support the Project

If you want to support ongoing development of **Post Quantum Marketplace**:

- **USDC (Arbitrum One)** — Minimum support: **$10**  
  `0x0798321eB0D99CcA26600970DF412f535d337542`
- **USDC (Solana)** — Minimum support: **$10**  
  `7cvHqpYJamdDm7hHAo5pEoqACfH6UqdWLwVeUgD5X2U9`
- **Bey Wallet / Ecash** (Receiving Mint: `21mint.me`):  
  `sidewestbacker@bey.cash`  
  `npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u`
- **Lightning (`@npub.cash`):**  
  `npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u@npub.cash`

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Configure all secrets (`SOLANA_ESCROW_PRIVATE_KEY`, `DATABASE_URL` / `NETLIFY_DB_URL`, `TELEGRAM_BOT_TOKEN`, `ADMIN_ACCESS_TOKEN`, `WALLET_ENCRYPTION_KEY`) strictly via environment variables — never commit secrets to Git.
