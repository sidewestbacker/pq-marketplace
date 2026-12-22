# Post Quantum Marketplace — Whitepaper (PL)

**Wersja 1.0 · Live na Netlify oraz jako Telegram Mini App**  
**Twórca:** [@sidewestbacker na X](https://x.com/sidewestbacker)  
**Oficjalne repozytorium:** [github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)  
**Aplikacja live:** [pq-marketplace.netlify.app](https://pq-marketplace.netlify.app)

---

## 1. Wizja

Post Quantum Marketplace (PQM) to minimalistyczny, szanujący prywatność rynek P2P **wyłącznie dla fizycznych przedmiotów**, uporządkowany według **Regionów i Miast na całym świecie** — bez zbędnych drzew kategorii. Transakcje są zabezpieczone przez **Live Solana Mainnet Escrow**, **Bey Wallet / Lightning** oraz **Cashu (PQ Mint)**.

## 2. Fizyczny handel lokalny bez kategorii

- **Tylko przedmioty fizyczne:** Każde ogłoszenie przypisane jest do konkretnego regionu i miasta.
- **5 języków:** niemiecki (`DE`, domyślny), polski (`PL`), angielski (`EN`), rosyjski (`RU`) i ukraiński (`UA`) z flagami SVG.
- **Minimalistyczny interfejs mobile-first:** Zbudowany w `shadcn/ui` i Next.js pod szybkie działanie w Telegram Mini App.

## 3. Kanały płatności i Live Solana Mainnet Escrow

1. **Live Solana Mainnet Escrow:** Każde zamówienie posiada unikalny klucz referencyjny oraz memo (`ord_...`). Wpłaty są weryfikowane on-chain w sieci Solana Mainnet, a wypłaty i zwroty podpisywane automatycznie z linkiem do Solscan.
2. **Bey Wallet / Lightning (`@npub.cash`):** Płatności ecash/Lightning z kodem QR i potwierdzeniem.
3. **Cashu (PQ Mint):** Prywatne blokowanie tokenów `cashuA` / `cashuB` z automatycznym rozliczeniem.

## 4. Przejrzysty podział opłat (88% / 10% / 2%)

| Udział | Procent | Przeznaczenie |
| :--- | :---: | :--- |
| **Wypłata dla sprzedawcy** | **88%** | Przekazywana sprzedawcy po potwierdzeniu dostawy |
| **Prowizja platformy** | **10%** | Infrastruktura, moderacja i utrzymanie |
| **Fundusz rozwoju Marketplace** | **2%** | Rozwój kodu, audyty bezpieczeństwa i ekosystem |

## 5. Token PQM na Solanie (Wkrótce) i Roadmap

Token SPL **PQM** zostanie uruchomiony najpierw na Solana Devnet, a następnie na Mainnet wraz z rankingiem 100 000 PQM. Pełna mapa drogowa znajduje się w [docs/ROADMAP.md](./ROADMAP.md).

## 6. Twórca, autentyczność i wsparcie projektu

- **Twórca na X:** [https://x.com/sidewestbacker](https://x.com/sidewestbacker)
- **GitHub:** [https://github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)
- **USDC (Arbitrum)** (Minimalna wpłata wsparcia: **10 $**): `0x0798321eB0D99CcA26600970DF412f535d337542`
- **USDC (Solana)** (Minimalna wpłata wsparcia: **10 $**): `7cvHqpYJamdDm7hHAo5pEoqACfH6UqdWLwVeUgD5X2U9`
- **Bey Wallet / Ecash** (Mint: `21mint.me`): `sidewestbacker@bey.cash`
- **Lightning:** `npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u@npub.cash`
