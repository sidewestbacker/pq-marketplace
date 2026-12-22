import Link from "next/link";

const GITHUB_BASE = "https://github.com/sidewestbacker/pq-marketplace/blob/main/docs";

export default function WhitepaperPage() {
  return (
    <main className="shell">
      <div className="stack panel mx-auto" style={{ gap: "16px", paddingTop: "12px" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1>Post Quantum Marketplace — Whitepaper &amp; Roadmap</h1>
            <p className="small muted mt-1">
              Physical-Only Local Commerce · Live Solana Mainnet Escrow (88% / 10% / 2%) · Cashu PQ Mint · Telegram Mini App
            </p>
          </div>
          <Link className="group-badge" href="/">← Marketplace</Link>
        </div>

        <section className="card pad stack">
          <h2>1. Vision &amp; Architecture</h2>
          <p className="small muted leading-relaxed">
            Post Quantum Marketplace (PQM) is a minimalist peer-to-peer marketplace exclusively for physical goods, organized worldwide by Region and City with zero category clutter. Built in 5 languages (DE default, PL, EN, RU, UA) and delivered natively as a Telegram Mini App.
          </p>
        </section>

        <section className="card pad stack">
          <h2>2. Live Solana Mainnet Escrow &amp; Fee Split (88% / 10% / 2%)</h2>
          <ul className="faq-points small">
            <li>Unique Solana reference key &amp; order memo (<code>ord_...</code>) for replay-proof on-chain verification.</li>
            <li>Atomic release split: <strong>88% Seller</strong> · <strong>10% Platform Commission</strong> · <strong>2% Development Fund</strong>.</li>
            <li>On-chain refunds directly to buyer wallet + Solscan transaction proofs.</li>
            <li>Full multi-rail support with Bey Wallet, Lightning (<code>@npub.cash</code>), and Cashu PQ Mint.</li>
          </ul>
        </section>

        <section className="card pad stack">
          <h2>3. Roadmap</h2>
          <ul className="faq-points small">
            <li><strong>Phase 1 (Live):</strong> Worldwide Region/City physical marketplace, 5 languages, Telegram Mini App, Live Solana Escrow (88/10/2), RBAC Admin Panel &amp; Netlify DB.</li>
            <li><strong>Phase 2 (In Progress):</strong> City Sales Communities expansion, dispute analytics, merchant reputation &amp; verified local hubs.</li>
            <li><strong>Phase 3 (Upcoming):</strong> PQM SPL Token on Solana Devnet → Mainnet, 100,000 PQM Leaderboard tiers &amp; governance.</li>
            <li><strong>Phase 4 (Long-Term):</strong> Cross-city fulfillment network, open developer SDK &amp; community-run mints.</li>
          </ul>
        </section>

        <section className="card pad stack">
          <h2>4. Official Links &amp; Full Whitepaper Documents</h2>
          <div className="flex flex-wrap gap-2">
            <a className="group-badge" href={`${GITHUB_BASE}/WHITEPAPER.md`} target="_blank" rel="noreferrer">Whitepaper (EN)</a>
            <a className="group-badge" href={`${GITHUB_BASE}/WHITEPAPER_DE.md`} target="_blank" rel="noreferrer">Whitepaper (DE)</a>
            <a className="group-badge" href={`${GITHUB_BASE}/WHITEPAPER_PL.md`} target="_blank" rel="noreferrer">Whitepaper (PL)</a>
            <a className="group-badge" href={`${GITHUB_BASE}/ROADMAP.md`} target="_blank" rel="noreferrer">Roadmap (GitHub)</a>
            <a className="group-badge" href="https://x.com/sidewestbacker" target="_blank" rel="noreferrer">Creator: @sidewestbacker on X</a>
            <a className="group-badge" href="https://github.com/sidewestbacker/pq-marketplace" target="_blank" rel="noreferrer">GitHub Repository</a>
          </div>
        </section>
      </div>
    </main>
  );
}
