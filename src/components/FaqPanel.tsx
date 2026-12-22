"use client";

import { useEffect, useState } from "react";
import { FAQ_COPY, type FaqCopy } from "@/lib/faq-copy";
import type { Lang } from "@/lib/i18n";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

function Icon({ kind }: { kind: number }) {
  const paths = [
    "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-6 9c.6-3.4 3-5 6-5s5.4 1.6 6 5",
    "M4 8h16v10H4zM8 8V6a4 4 0 0 1 8 0v2",
    "M5 7h14v12H5zM8 11h8M8 15h5",
    "M6 18V8l6-4 6 4v10M10 18v-5h4v5",
    "M12 3 4 7v6c0 4 3.4 6.6 8 8 4.6-1.4 8-4 8-8V7z",
  ];
  return (
    <svg className="faq-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[kind]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg className="faq-arrow" viewBox="0 0 28 16" aria-hidden="true">
      <path d="M2 8 H20" stroke="#34d399" strokeWidth="2" />
      <path d="M18 3 L26 8 L18 13 Z" fill="#34d399" />
    </svg>
  );
}

function QrMark() {
  return (
    <svg className="faq-qr-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="4" fill="#fff" />
      <rect x="4" y="4" width="8" height="8" fill="#0b1218" />
      <rect x="20" y="4" width="8" height="8" fill="#0b1218" />
      <rect x="4" y="20" width="8" height="8" fill="#0b1218" />
      <rect x="16" y="16" width="5" height="5" fill="#0b1218" />
      <rect x="23" y="23" width="5" height="5" fill="#0b1218" />
    </svg>
  );
}

function Flow({ labels }: { labels: string[] }) {
  return (
    <div className="faq-flow" role="img" aria-label={labels.join(" → ")}>
      {labels.map((label, index) => (
        <div key={`${label}-${index}`} className="faq-flow-item">
          <div className="faq-node">
            <span>{index + 1}</span>
            <strong>{label}</strong>
          </div>
          {index < labels.length - 1 && <Arrow />}
        </div>
      ))}
    </div>
  );
}

function BuyDiagram({ copy }: { copy: FaqCopy }) {
  const label = [copy.mock.region, copy.mock.city, copy.mock.checkout, copy.mock.bey, copy.mock.cashu, copy.mock.solana, copy.mock.lock, copy.mock.handover, copy.mock.release].join(" → ");
  return (
    <div className="faq-buy" role="img" aria-label={label}>
      <div className="faq-flow">
        <div className="faq-flow-item"><div className="faq-node"><span>1</span><strong>{copy.mock.region} · {copy.mock.city}</strong></div><Arrow /></div>
        <div className="faq-flow-item"><div className="faq-node"><span>2</span><strong>{copy.mock.checkout}</strong></div></div>
      </div>
      <div className="faq-pay-row">
        {[copy.mock.bey, copy.mock.cashu, copy.mock.solana].map((item) => (
          <div key={item} className="faq-pay-tile"><QrMark /><strong>{item}</strong></div>
        ))}
      </div>
      <div className="faq-flow">
        <div className="faq-flow-item"><div className="faq-node lock"><span>3</span><strong>{copy.mock.lock}</strong></div><Arrow /></div>
        <div className="faq-flow-item"><div className="faq-node lock"><span>4</span><strong>{copy.mock.handover}</strong></div><Arrow /></div>
        <div className="faq-flow-item"><div className="faq-node lock"><span>5</span><strong>{copy.mock.release} / {copy.mock.dispute}</strong></div></div>
      </div>
      <div className="faq-split-bar">
        <div className="faq-split-track"><span className="seller" /><span className="fee" /><span className="dev" /></div>
        <p>{copy.splitSeller} · {copy.splitFee} · {copy.splitDev} · {copy.splitOwner}</p>
      </div>
    </div>
  );
}

function Mock({ index, copy }: { index: number; copy: FaqCopy }) {
  if (index === 0) {
    return (
      <div className="faq-mock" aria-hidden="true">
        <div className="faq-mock-card">
          <span className="faq-chip">Telegram</span>
          <strong>{copy.mock.login}</strong>
        </div>
        <div className="faq-mock-card">
          <span className="faq-chip">Solana</span>
          <strong>{copy.mock.wallet}</strong>
          <span className="mono">7xK…pQ2</span>
        </div>
        <div className="faq-mock-card wide">
          <strong>{copy.mock.addresses}</strong>
          <span>name@bey.cash</span>
          <span>npub1…@npub.cash</span>
        </div>
      </div>
    );
  }
  if (index === 1) {
    return (
      <div className="faq-mock" aria-hidden="true">
        <div className="faq-mock-card">
          <span className="faq-chip">{copy.mock.region}</span>
          <span className="faq-chip on">{copy.mock.city}</span>
        </div>
        <div className="faq-mock-card">
          <strong>{copy.mock.checkout}</strong>
          <span className="price">{copy.mock.price}</span>
          <span className="small muted">{copy.mock.preview}</span>
        </div>
        <div className="faq-mock-card">
          <div className="faq-qr" />
          <strong>{copy.mock.bey}</strong>
        </div>
      </div>
    );
  }
  if (index === 2) {
    return (
      <div className="faq-mock" aria-hidden="true">
        <div className="faq-mock-card wide">
          <strong>{copy.mock.listing}</strong>
          <span>{copy.mock.city} · {copy.mock.region}</span>
          <span className="price">{copy.mock.price}</span>
          <span className="small muted">{copy.mock.preview}</span>
          <span className="faq-chip">{copy.mock.community}</span>
        </div>
      </div>
    );
  }
  if (index === 3) {
    return (
      <div className="faq-mock" aria-hidden="true">
        <div className="faq-mock-card wide">
          <strong>{copy.mock.community}</strong>
          <span>{copy.mock.city} · {copy.mock.region}</span>
          <span className="mono">@citysales · t.me/citysales</span>
          <span className="small muted">{copy.mock.members}: 12</span>
        </div>
      </div>
    );
  }
  return (
    <div className="faq-mock" aria-hidden="true">
      <div className="faq-mock-card wide">
        <span className="faq-chip">{copy.mock.comingSoon}</span>
        <strong>{copy.mock.hold}</strong>
      </div>
    </div>
  );
}

type SplitExample = {
  sellerSats: number;
  feeSats: number;
  devSats: number;
  ownerSats: number;
  sellerFiat?: { eur: number; usd: number; pln: number };
  feeFiat?: { eur: number; usd: number; pln: number };
  devFiat?: { eur: number; usd: number; pln: number };
  ownerFiat?: { eur: number; usd: number; pln: number };
  sellerSol?: string | null;
  feeSol?: string | null;
  devSol?: string | null;
  ownerSol?: string | null;
};

function money(sats: number, fiat?: { eur: number; usd: number; pln: number }, sol?: string | null) {
  const parts = [`${sats} sats`];
  if (fiat) parts.push(`${fiat.eur.toFixed(2)} EUR`, `${fiat.usd.toFixed(2)} USD`, `${fiat.pln.toFixed(2)} PLN`);
  if (sol) parts.push(`${sol} SOL`);
  return parts.join(" · ");
}

export function FaqPanel({ lang }: { lang: Lang }) {
  const copy = FAQ_COPY[lang];
  const [example, setExample] = useState<SplitExample | null>(null);
  useEffect(() => {
    fetch("/api/split-example")
      .then((response) => response.json())
      .then((data: SplitExample) => {
        if (data.sellerSats + data.feeSats + data.devSats === 10000) setExample(data);
      })
      .catch(() => undefined);
  }, []);

  return (
    <section className="stack faq-panel">
      <Card><CardContent className="stack pad">
        <h2>{copy.title}</h2>
        <Alert><AlertDescription>{copy.intro}</AlertDescription></Alert>
      </CardContent></Card>
      <Separator />
      <h3>{copy.guides}</h3>
      <Accordion type="single" collapsible defaultValue="guide-0" className="stack">
        {copy.steps.map((step, index) => (
          <AccordionItem key={step.title} value={`guide-${index}`}>
            <AccordionTrigger>
              <span className="faq-step-head">
                <Badge className="faq-badge">{index + 1}</Badge>
                <Icon kind={index} />
                <span>{step.title}</span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="stack faq-step">
              <p className="small">{step.body}</p>
              {step.kind === "escrow" || step.kind === "buy" ? <BuyDiagram copy={copy} /> : <Flow labels={copy.flows[index] ?? []} />}
              <Mock index={step.kind === "login" || step.kind === "payout" ? 0 : step.kind === "buy" || step.kind === "escrow" ? 1 : step.kind === "market" ? 2 : step.kind === "community" ? 3 : 4} copy={copy} />
              {(step.kind === "buy" || step.kind === "escrow") && (
                <div className="stack">
                  <p className="small muted">{copy.splitExample}</p>
                  <div className="faq-split">
                    <div><strong>88%</strong><span>{copy.splitSeller}</span>{example ? <em>{money(example.sellerSats, example.sellerFiat, example.sellerSol)}</em> : null}</div>
                    <div><strong>10%</strong><span>{copy.splitFee}</span>{example ? <em>{money(example.feeSats, example.feeFiat, example.feeSol)}</em> : null}</div>
                    <div><strong>2%</strong><span>{copy.splitDev}</span>{example ? <em>{money(example.devSats, example.devFiat, example.devSol)}</em> : null}</div>
                    <div><strong>12%</strong><span>{copy.splitOwner}</span>{example ? <em>{money(example.ownerSats, example.ownerFiat, example.ownerSol)}</em> : null}</div>
                  </div>
                </div>
              )}
              {step.kind === "pqm" && (
                <div className="faq-tiers">
                  {copy.tiers.map((tier) => (
                    <div key={tier.name} className="faq-tier"><strong>{tier.name}</strong><span>{tier.min}</span></div>
                  ))}
                </div>
              )}
              <ol className="faq-points">
                {step.points.map((point) => <li key={point}>{point}</li>)}
              </ol>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <h3>{copy.questions}</h3>
      <Accordion type="single" collapsible defaultValue="faq-0" className="stack">
        {copy.faqs.map((item, index) => (
          <AccordionItem key={item.q} value={`faq-${index}`}>
            <AccordionTrigger>{item.q}</AccordionTrigger>
            <AccordionContent>{item.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
