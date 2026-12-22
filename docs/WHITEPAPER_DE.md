# Post Quantum Marketplace — Whitepaper (DE)

**Version 1.0 · Live auf Netlify & als Telegram Mini App**  
**Gründer:** [@sidewestbacker auf X](https://x.com/sidewestbacker)  
**Offizielles Repository:** [github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)  
**Live-App:** [pq-marketplace.netlify.app](https://pq-marketplace.netlify.app)

---

## 1. Vision

Post Quantum Marketplace (PQM) ist ein minimalistischer, datenschutzfreundlicher Peer-to-Peer-Marktplatz **ausschließlich für physische Güter**, organisiert nach **weltweiten Regionen und Städten** — ganz ohne überladene Kategoriebäume. Käufer und Verkäufer handeln lokal und sicher über **Live Solana Mainnet Escrow**, **Bey Wallet / Lightning** oder **Cashu (PQ Mint)**.

## 2. Lokaler Handel ohne Kategorien

- **Nur physische Produkte:** Jedes Angebot ist klar einer Region und Stadt zugeordnet.
- **5 Sprachen integriert:** Deutsch (`DE`, Standard), Polnisch (`PL`), Englisch (`EN`), Russisch (`RU`) und Ukrainisch (`UA`) mit SVG-Flaggen.
- **Minimalistisches Mobile-First-Design:** Entwickelt mit `shadcn/ui` und Next.js für schnelle Bedienung in der Telegram Mini App.

## 3. Zahlungswege & Live Solana Mainnet Escrow

1. **Live Solana Mainnet Escrow:** Jede Bestellung erhält einen eindeutigen Referenzschlüssel und ein Memo (`ord_...`). Einzahlungen werden direkt on-chain verifiziert; Auszahlungen und Rückerstattungen werden atomar signiert und auf Solscan nachgewiesen.
2. **Bey Wallet / Lightning (`@npub.cash`):** Direkte Ecash-/Lightning-Zahlungen mit QR-Code und Bestätigungsprozess.
3. **Cashu (PQ Mint):** Datenschutzorientierte Ecash-Token-Sperrung (`cashuA` / `cashuB`) mit automatischer Aufteilung.

## 4. Transparente Gebührenaufteilung (88% / 10% / 2%)

| Anteil | Prozentsatz | Zweck |
| :--- | :---: | :--- |
| **Verkäufer-Auszahlung** | **88%** | Direkte Auszahlung nach Lieferbestätigung |
| **Plattformgebühr** | **10%** | Infrastruktur, Betrieb und Moderation |
| **Entwicklungsfonds** | **2%** | Weiterentwicklung, Sicherheitsaudits und Wachstum |

## 5. PQM-Token auf Solana (Demnächst) & Roadmap

Der PQM-SPL-Token auf Solana startet zunächst im Devnet und anschließend im Mainnet inklusive 100.000-PQM-Rangliste. Die vollständige Roadmap finden Sie in [docs/ROADMAP.md](./ROADMAP.md).

## 6. Gründer & Projekt unterstützen

- **Gründer auf X:** [https://x.com/sidewestbacker](https://x.com/sidewestbacker)
- **GitHub:** [https://github.com/sidewestbacker/pq-marketplace](https://github.com/sidewestbacker/pq-marketplace)
- **USDC (Arbitrum)** (Mindestbetrag: **10 $**): `0x0798321eB0D99CcA26600970DF412f535d337542`
- **USDC (Solana)** (Mindestbetrag: **10 $**): `7cvHqpYJamdDm7hHAo5pEoqACfH6UqdWLwVeUgD5X2U9`
- **Bey Wallet / Ecash** (Mint: `21mint.me`): `sidewestbacker@bey.cash`
- **Lightning:** `npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u@npub.cash`
