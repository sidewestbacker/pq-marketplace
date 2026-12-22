# Post Quantum Marketplace — Whitepaper

**Version 1.0 · Live on Netlify & Telegram Mini App**  
**Creator:** [@sidewestbacker on X](https://x.com/sidewestbacker)  
**Official Repository:** [github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)  
**Live App:** [pq-marketplace.netlify.app](https://pq-marketplace.netlify.app)

---

## 1. Vision

Post Quantum Marketplace (PQM) is a minimalist, privacy-respecting peer-to-peer marketplace for **physical goods only**, organized strictly by **worldwide Regions and Cities** — with **zero legacy category trees**. Buyers and sellers discover local offers directly in their city or region, lock funds in non-custodial/programmatic escrow, and settle seamlessly via **Live Solana Mainnet Escrow**, **Bey Wallet / Lightning**, or **Cashu (PQ Mint)**.

## 2. Physical-Only, Zero-Category Local Commerce

- **No digital spam or cluttered category menus:** Listings are anchored to a real-world Region and City.
- **5 Languages built in:** German (`DE`, default), Polish (`PL`), English (`EN`), Russian (`RU`), and Ukrainian (`UA`) with crisp SVG flags.
- **Mobile-first minimalist UI:** Built with `shadcn/ui` and Next.js for instant loading inside the Telegram Mini App and mobile browsers.

## 3. Telegram Mini App & Automatic Onboarding

- Direct integration with Telegram (`@PQMarketBot`) and community launcher (`@postquantum_marketplace`).
- One-tap verified Telegram sign-in automatically provisions user identity and Solana wallet bindings with zero manual seed setup required for everyday browsing and ordering.

## 4. Payment Rails & Live Solana Mainnet Escrow

Post Quantum Marketplace supports three settlement rails:

1. **Live Solana Mainnet Escrow (Primary On-Chain Rail):**
   - Each order receives a unique Solana reference key and order memo (`ord_...`) to prevent replay attacks and guarantee exact order-to-transaction binding.
   - Funds are verified on-chain via Solana Mainnet RPC (`getSignatureStatuses` + `getTransaction` with `jsonParsed` balance deltas, memo, and reference checks).
   - On buyer confirmation (or 72h auto-release / admin arbitration), the Escrow engine signs and broadcasts an atomic on-chain split transaction with Solscan verification links.
   - Refunds return funds on-chain directly to the buyer's wallet.
2. **Bey Wallet / Lightning (`@npub.cash`):**
   - Direct ecash/Lightning settlement with QR codes, copyable handles, and seller/admin confirmation flow.
3. **Cashu (Post Quantum Mint):**
   - Privacy-preserving ecash token locking (`cashuA` / `cashuB`) with automatic 88% seller credit and 10% + 2% fee vault accounting.

## 5. Transparent Fee Split (88% / 10% / 2%)

Every completed Escrow trade follows a deterministic, transparent split:

| Share | Percentage | Purpose |
| :--- | :---: | :--- |
| **Seller Payout** | **88%** | Released directly to the seller upon delivery confirmation |
| **Platform Commission** | **10%** | Infrastructure, liquidity, moderation, and operations |
| **Marketplace Development Fund** | **2%** | Ongoing engineering, security audits, and ecosystem growth |

*All figures are displayed live in `sats`, `SOL`, `EUR`, `USD`, and `PLN` before funding.*

## 6. PQM Token on Solana (Coming Soon) & 100k Leaderboard

- **PQM** is the upcoming Solana SPL ecosystem token for Post Quantum Marketplace.
- **100,000 PQM Leaderboard:** Holders reaching the qualification threshold unlock community prestige tiers (**Quantum Founder**, **Quantum Council**, **Quantum Sovereign**) and top-10 recognition across City Sales Communities.
- Devnet testing precedes Mainnet deployment to guarantee full auditability.

## 7. City Sales Communities

Users can create and join local **City Sales Communities** tied to a real city and region, featuring member feeds, local listings, and Telegram group bridges.

## 8. Security & Privacy Architecture

- **Zero secrets in client bundles or source repositories:** Escrow signing keys (`SOLANA_ESCROW_PRIVATE_KEY`), webhook secrets, and admin tokens live strictly in encrypted server environment variables.
- **Strict RBAC Admin Console:** All administrative endpoints require authenticated staff sessions with granular permissions (`manage_escrow`, `manage_listings`, `manage_communities`, `view_wallets`, `manage_wallets`, `manage_pqm`, `manage_permissions`) and full audit logging.
- **Replay & Double-Spend Protection:** Unique `funding_ref` constraints, transactional row locking, and on-chain reference + memo enforcement.

## 9. Roadmap

See the full 4-phase roadmap in [docs/ROADMAP.md](./ROADMAP.md).

## 10. Creator, Authenticity & Project Support

- **Creator on X:** [https://x.com/sidewestbacker](https://x.com/sidewestbacker)
- **Official GitHub:** [https://github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)

### Support Project Development

- **USDC (Arbitrum One)** — Minimum support: **$10**  
  `0x0798321eB0D99CcA26600970DF412f535d337542`
- **USDC (Solana)** — Minimum support: **$10**  
  `7cvHqpYJamdDm7hHAo5pEoqACfH6UqdWLwVeUgD5X2U9`
- **Bey Wallet / Ecash** (Receiving Mint: `21mint.me`):  
  `sidewestbacker@bey.cash`  
  `npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u`
- **Lightning (`@npub.cash`):**  
  `npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u@npub.cash`
