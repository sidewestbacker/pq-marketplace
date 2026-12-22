"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { t, type Lang } from "@/lib/i18n";

const GITHUB_BASE = "https://github.com/sidewestbacker/pq-marketplace/blob/main/docs";

const COPY: Record<Lang, {
  visionTitle: string;
  visionBody: string;
  escrowTitle: string;
  escrowPoints: string[];
  tokenTitle: string;
  tokenBody: string;
  roadmapTitle: string;
  phases: Array<{ badge: string; title: string; detail: string }>;
  docsLabel: string;
}> = {
  de: {
    visionTitle: "Vision & Lokaler Handel",
    visionBody: "Post Quantum Marketplace ist ein minimalistischer P2P-Marktplatz ausschließlich für physische Güter, geordnet nach weltweiten Regionen und Städten — ohne Kategoriebäume, in 5 Sprachen und direkt als Telegram Mini App.",
    escrowTitle: "Live Solana Mainnet Escrow & Gebühren (88 / 10 / 2)",
    escrowPoints: [
      "Eindeutiger Solana-Referenzschlüssel und Bestell-Memo (ord_…) gegen Replay-Angriffe.",
      "88% Verkäufer-Auszahlung · 10% Plattformgebühr · 2% Entwicklungsfonds — atomar on-chain.",
      "Zusätzlich Bey Wallet, Lightning (@npub.cash) und Cashu (PQ Mint) mit Solscan-Nachweisen.",
    ],
    tokenTitle: "PQM-Token (Solana) & 100k-Rangliste",
    tokenBody: "Der PQM-SPL-Token startet zunächst im Solana Devnet und anschließend im Mainnet mit Ranglisten-Stufen (Quantum Founder, Council, Sovereign) für lokale Communities.",
    roadmapTitle: "Roadmap (4 Phasen)",
    phases: [
      { badge: "Live", title: "Phase 1 — Fundament", detail: "Weltweiter Region-/Stadt-Marktplatz, 5 Sprachen, Telegram Mini App, Live Solana Escrow (88/10/2), Admin-Konsole & Netlify DB." },
      { badge: "Aktiv", title: "Phase 2 — Communities & Vertrauen", detail: "Ausbau lokaler Stadt-Communities, Streitfall-Analytik, Händler-Reputation & verifizierte Übergabepunkte." },
      { badge: "Geplant", title: "Phase 3 — PQM SPL & Governance", detail: "PQM-Token im Solana Devnet → Mainnet, 100.000-PQM-Rangliste & Community-Governance." },
      { badge: "Langfristig", title: "Phase 4 — Offenes Ökosystem", detail: "Städteübergreifendes Fulfillment, offenes Entwickler-SDK & föderierte Cashu-Mints." },
    ],
    docsLabel: "Vollständige Dokumente auf GitHub",
  },
  pl: {
    visionTitle: "Wizja i handel lokalny",
    visionBody: "Post Quantum Marketplace to minimalistyczny rynek P2P wyłącznie dla przedmiotów fizycznych, uporządkowany według Regionów i Miast na całym świecie — bez drzew kategorii, w 5 językach i w Telegram Mini App.",
    escrowTitle: "Live Solana Mainnet Escrow i podział (88 / 10 / 2)",
    escrowPoints: [
      "Unikalny klucz referencyjny Solana oraz memo zamówienia (ord_…) chroniące przed powtórnym użyciem.",
      "88% dla sprzedawcy · 10% prowizja platformy · 2% fundusz rozwoju — atomowo on-chain.",
      "Dodatkowo Bey Wallet, Lightning (@npub.cash) i Cashu (PQ Mint) z linkami Solscan.",
    ],
    tokenTitle: "Token PQM (Solana) i ranking 100k",
    tokenBody: "Token SPL PQM przechodzi testy na Solana Devnet przed startem na Mainnet wraz z progami rankingu 100 000 PQM (Quantum Founder, Council, Sovereign).",
    roadmapTitle: "Roadmap (4 fazy)",
    phases: [
      { badge: "Live", title: "Faza 1 — Fundament", detail: "Światowy rynek Region/Miasto, 5 języków, Telegram Mini App, Live Solana Escrow (88/10/2), Panel Admina i Netlify DB." },
      { badge: "W toku", title: "Faza 2 — Społeczności i zaufanie", detail: "Rozwój miejskich społeczności sprzedażowych, analityka sporów, reputacja sprzedawców i lokalne punkty odbioru." },
      { badge: "Wkrótce", title: "Faza 3 — Token PQM i Governance", detail: "Testy PQM SPL na Solana Devnet → start Mainnet, ranking 100 000 PQM i głosowania społeczności." },
      { badge: "Długofalowo", title: "Faza 4 — Otwarty ekosystem", detail: "Międzymiastowe dostawy z escrow, otwarte SDK i sfederowane minty Cashu." },
    ],
    docsLabel: "Pełna dokumentacja na GitHubie",
  },
  en: {
    visionTitle: "Vision & Local Physical Commerce",
    visionBody: "Post Quantum Marketplace is a minimalist P2P marketplace exclusively for physical goods, organized worldwide by Region and City — zero categories, 5 languages, and native Telegram Mini App onboarding.",
    escrowTitle: "Live Solana Mainnet Escrow & Fee Split (88 / 10 / 2)",
    escrowPoints: [
      "Unique Solana reference key and order memo (ord_…) preventing replay attacks.",
      "88% seller payout · 10% platform commission · 2% development fund — atomic on-chain settlement.",
      "Also supports Bey Wallet, Lightning (@npub.cash), and Cashu (PQ Mint) with Solscan proof links.",
    ],
    tokenTitle: "PQM Token (Solana) & 100k Leaderboard",
    tokenBody: "PQM SPL token launches on Solana Devnet for public testing before Mainnet release, powering the 100,000 PQM Leaderboard tiers (Quantum Founder, Council, Sovereign).",
    roadmapTitle: "Roadmap (4 Phases)",
    phases: [
      { badge: "Live", title: "Phase 1 — Foundation", detail: "Worldwide physical Region/City Marketplace, 5 languages, Telegram Mini App, Live Solana Escrow (88/10/2), Admin Panel & Netlify DB." },
      { badge: "In Progress", title: "Phase 2 — Communities & Trust", detail: "City Sales Communities expansion, dispute analytics, merchant reputation & verified local hubs." },
      { badge: "Upcoming", title: "Phase 3 — PQM SPL & Governance", detail: "PQM SPL token on Solana Devnet → Mainnet, 100,000 PQM Leaderboard tiers & community governance." },
      { badge: "Long-Term", title: "Phase 4 — Open Ecosystem", detail: "Cross-city fulfillment network, open developer SDK & community-run Cashu mints." },
    ],
    docsLabel: "Full documents on GitHub",
  },
  ru: {
    visionTitle: "Видение и локальная торговля",
    visionBody: "Post Quantum Marketplace — минималистичный P2P-рынок исключительно для физических товаров по регионам и городам мира — без категорий, на 5 языках и в Telegram Mini App.",
    escrowTitle: "Live Solana Mainnet Escrow (88 / 10 / 2)",
    escrowPoints: [
      "Уникальный ключ ссылки Solana и memo заказа (ord_…) защищают от повторного использования.",
      "88% продавцу · 10% комиссия платформы · 2% фонд развития — атомарно on-chain.",
      "Также Bey Wallet, Lightning (@npub.cash) и Cashu (PQ Mint) со ссылками на Solscan.",
    ],
    tokenTitle: "Токен PQM (Solana) и рейтинг 100k",
    tokenBody: "SPL-токен PQM сначала тестируется в Solana Devnet, затем выходит в Mainnet вместе с рейтингом 100 000 PQM.",
    roadmapTitle: "Дорожная карта (4 этапа)",
    phases: [
      { badge: "Live", title: "Этап 1 — Основа", detail: "Физический рынок по регионам и городам, 5 языков, Telegram Mini App, Live Solana Escrow (88/10/2), админ-панель и Netlify DB." },
      { badge: "В работе", title: "Этап 2 — Сообщества и доверие", detail: "Расширение городских сообществ, аналитика споров, репутация продавцов и локальные хабы." },
      { badge: "Скоро", title: "Этап 3 — PQM SPL и управление", detail: "Тест PQM в Solana Devnet → Mainnet, рейтинг 100 000 PQM и голосование сообщества." },
      { badge: "Долгосрочно", title: "Этап 4 — Открытая экосистема", detail: "Межгородская доставка, открытый SDK и федеративные Cashu mints." },
    ],
    docsLabel: "Полные документы на GitHub",
  },
  uk: {
    visionTitle: "Візія та локальна торгівля",
    visionBody: "Post Quantum Marketplace — мінімалістичний P2P-ринок виключно для фізичних товарів за регіонами та містами світу — без категорій, 5 мовами та в Telegram Mini App.",
    escrowTitle: "Live Solana Mainnet Escrow (88 / 10 / 2)",
    escrowPoints: [
      "Унікальний ключ посилання Solana та memo замовлення (ord_…) захищають від повторного використання.",
      "88% продавцю · 10% комісія платформи · 2% фонд розвитку — атомарно on-chain.",
      "Також Bey Wallet, Lightning (@npub.cash) і Cashu (PQ Mint) із посиланнями на Solscan.",
    ],
    tokenTitle: "Токен PQM (Solana) та рейтинг 100k",
    tokenBody: "SPL-токен PQM спочатку тестується в Solana Devnet, а потім запускається в Mainnet разом із рейтингом 100 000 PQM.",
    roadmapTitle: "Дорожня карта (4 фази)",
    phases: [
      { badge: "Live", title: "Фаза 1 — Фундамент", detail: "Фізичний ринок за регіонами й містами, 5 мов, Telegram Mini App, Live Solana Escrow (88/10/2), адмін-панель і Netlify DB." },
      { badge: "У роботі", title: "Фаза 2 — Спільноти та довіра", detail: "Розширення міських спільнот, аналітика спорів, репутація продавців і локальні хаби." },
      { badge: "Незабаром", title: "Фаза 3 — PQM SPL і Governance", detail: "Тест PQM у Solana Devnet → Mainnet, рейтинг 100 000 PQM і голосування спільноти." },
      { badge: "Довгостроково", title: "Фаза 4 — Відкрита екосистема", detail: "Міжміська доставка, відкритий SDK і федеративні Cashu mints." },
    ],
    docsLabel: "Повні документи на GitHub",
  },
};

export function WhitepaperDialog({ lang, open, onOpenChange }: { lang: Lang; open: boolean; onOpenChange: (open: boolean) => void }) {
  const c = COPY[lang] ?? COPY.de;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t(lang, "close")}>
        <DialogHeader>
          <DialogTitle>{t(lang, "whitepaperTitle")}</DialogTitle>
          <DialogDescription>{t(lang, "whitepaperSubtitle")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="whitepaper">
          <TabsList>
            <TabsTrigger value="whitepaper">{t(lang, "whitepaper")}</TabsTrigger>
            <TabsTrigger value="roadmap">{c.roadmapTitle}</TabsTrigger>
          </TabsList>
          <TabsContent value="whitepaper" className="stack">
            <Card>
              <CardHeader><CardTitle>{c.visionTitle}</CardTitle></CardHeader>
              <CardContent><p className="small muted leading-relaxed">{c.visionBody}</p></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>{c.escrowTitle}</CardTitle></CardHeader>
              <CardContent>
                <ul className="faq-points small">
                  {c.escrowPoints.map((pt, i) => <li key={i}>{pt}</li>)}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>{c.tokenTitle}</CardTitle></CardHeader>
              <CardContent><p className="small muted leading-relaxed">{c.tokenBody}</p></CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="roadmap" className="stack">
            {c.phases.map((phase) => (
              <Card key={phase.title}>
                <CardContent className="stack pad">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">{phase.title}</strong>
                    <Badge variant={phase.badge === "Live" ? "success" : "outline"}>{phase.badge}</Badge>
                  </div>
                  <p className="small muted leading-relaxed">{phase.detail}</p>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>

        <div className="stack pt-3 border-t border-white/10">
          <span className="small muted">{c.docsLabel}</span>
          <div className="flex flex-wrap gap-2">
            <a className="group-badge" href={`${GITHUB_BASE}/WHITEPAPER.md`} target="_blank" rel="noreferrer">Whitepaper (EN)</a>
            <a className="group-badge" href={`${GITHUB_BASE}/WHITEPAPER_DE.md`} target="_blank" rel="noreferrer">Whitepaper (DE)</a>
            <a className="group-badge" href={`${GITHUB_BASE}/WHITEPAPER_PL.md`} target="_blank" rel="noreferrer">Whitepaper (PL)</a>
            <a className="group-badge" href={`${GITHUB_BASE}/ROADMAP.md`} target="_blank" rel="noreferrer">Roadmap</a>
            <a className="group-badge" href="https://x.com/sidewestbacker" target="_blank" rel="noreferrer">{t(lang, "creatorLabel")}</a>
            <a className="group-badge" href="https://github.com/sidewestbacker/pq-marketplace" target="_blank" rel="noreferrer">{t(lang, "githubRepo")}</a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
