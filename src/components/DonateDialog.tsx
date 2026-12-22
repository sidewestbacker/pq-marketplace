"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ADMIN_ECASH,
  ADMIN_LIGHTNING,
  ADMIN_NPUB,
  ADMIN_RECEIVING_MINT,
  SUPPORT_ARBITRUM_USDC,
  SUPPORT_MIN_USD,
  SUPPORT_SOLANA_USDC,
} from "@/lib/donations";
import { t, type Lang } from "@/lib/i18n";
import { copyToClipboard, openExternalUrl } from "@/lib/telegram-webapp";

function useQr(payload: string) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!payload) {
      setSrc("");
      return;
    }
    QRCode.toDataURL(payload, { margin: 2, width: 420, color: { dark: "#000000", light: "#ffffff" } })
      .then(setSrc)
      .catch(() => setSrc(""));
  }, [payload]);
  return src;
}

export function DonateDialog({ lang, open, onOpenChange, onCopied }: { lang: Lang; open: boolean; onOpenChange: (open: boolean) => void; onCopied: () => void }) {
  const hasUsdc = Boolean(SUPPORT_ARBITRUM_USDC || SUPPORT_SOLANA_USDC);
  const arbQr = useQr(open && SUPPORT_ARBITRUM_USDC ? SUPPORT_ARBITRUM_USDC : "");
  const solUsdcQr = useQr(open && SUPPORT_SOLANA_USDC ? SUPPORT_SOLANA_USDC : "");
  const ecashQr = useQr(open ? ADMIN_ECASH : "");
  const npubQr = useQr(open ? ADMIN_NPUB : "");
  const lightningQr = useQr(open ? `lightning:${ADMIN_LIGHTNING}` : "");

  async function copy(value: string) {
    if (await copyToClipboard(value)) onCopied();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t(lang, "close")}>
        <DialogHeader>
          <DialogTitle>{t(lang, "donateTitle")}</DialogTitle>
          <DialogDescription>{t(lang, "donateHint")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={hasUsdc ? "usdc" : "ecash"}>
          <TabsList>
            {hasUsdc && <TabsTrigger value="usdc">{t(lang, "usdcTab")}</TabsTrigger>}
            <TabsTrigger value="ecash">{t(lang, "ecashTab")}</TabsTrigger>
            <TabsTrigger value="lightning">{t(lang, "lightningTab")}</TabsTrigger>
          </TabsList>

          {hasUsdc && (
            <TabsContent value="usdc" className="stack">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">{t(lang, "supportMinUsd")}</Badge>
                <Badge variant="outline">USDC · ${SUPPORT_MIN_USD}+</Badge>
              </div>
              <p className="small muted">{t(lang, "usdcHint")}</p>
              {SUPPORT_ARBITRUM_USDC && (
                <Card>
                  <CardContent className="stack pad">
                    <div className="flex items-center justify-between gap-2">
                      <strong>{t(lang, "usdcArbitrum")}</strong>
                      <Badge variant="outline">Arbitrum One</Badge>
                    </div>
                    <div className="qr-card">
                      {arbQr ? <img src={arbQr} alt="USDC Arbitrum QR" /> : <span>QR</span>}
                      <strong>USDC · Arbitrum</strong>
                    </div>
                    <p className="mono">{SUPPORT_ARBITRUM_USDC}</p>
                    <Button variant="outline" onClick={() => copy(SUPPORT_ARBITRUM_USDC)}>{t(lang, "copyAddress")}</Button>
                  </CardContent>
                </Card>
              )}
              {SUPPORT_SOLANA_USDC && (
                <Card>
                  <CardContent className="stack pad">
                    <div className="flex items-center justify-between gap-2">
                      <strong>{t(lang, "usdcSolana")}</strong>
                      <Badge variant="outline">Solana</Badge>
                    </div>
                    <div className="qr-card">
                      {solUsdcQr ? <img src={solUsdcQr} alt="USDC Solana QR" /> : <span>QR</span>}
                      <strong>USDC · Solana</strong>
                    </div>
                    <p className="mono">{SUPPORT_SOLANA_USDC}</p>
                    <Button variant="outline" onClick={() => copy(SUPPORT_SOLANA_USDC)}>{t(lang, "copyAddress")}</Button>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          )}

          <TabsContent value="ecash" className="stack">
            <Card>
              <CardContent className="stack pad">
                <div className="qr-card">
                  {ecashQr ? <img src={ecashQr} alt="Ecash QR" /> : <span>QR</span>}
                  <strong>{ADMIN_ECASH}</strong>
                </div>
                <p className="mono">{ADMIN_ECASH}</p>
                <Button variant="outline" onClick={() => copy(ADMIN_ECASH)}>{t(lang, "copyHandle")}</Button>
                <div className="qr-card">
                  {npubQr ? <img src={npubQr} alt="Nostr npub QR" /> : <span>QR</span>}
                  <strong>npub</strong>
                </div>
                <p className="mono">{ADMIN_NPUB}</p>
                <Button variant="outline" onClick={() => copy(ADMIN_NPUB)}>{t(lang, "copyNpub")}</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="lightning" className="stack">
            <Card>
              <CardContent className="stack pad">
                <div className="qr-card">
                  {lightningQr ? <img src={lightningQr} alt="Lightning QR" /> : <span>QR</span>}
                  <strong>{t(lang, "lightningTab")}</strong>
                </div>
                <p className="mono">{ADMIN_LIGHTNING}</p>
                <Badge>{t(lang, "receivingMint")}: {ADMIN_RECEIVING_MINT}</Badge>
                <Button variant="outline" onClick={() => copy(ADMIN_LIGHTNING)}>{t(lang, "copyHandle")}</Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <Card>
          <CardContent className="stack pad">
            <div className="flex items-center justify-between gap-2">
              <strong>{t(lang, "cakePayTab")}</strong>
              <Badge variant="outline">XMR · BTC · Lightning</Badge>
            </div>
            <p className="small muted">{t(lang, "cakePaySupportHint")}</p>
            <Button size="sm" variant="outline" onClick={() => openExternalUrl("https://cakepay.com")}>
              {t(lang, "cakePayOpen")}
            </Button>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
          <a className="group-badge" href="https://x.com/sidewestbacker" target="_blank" rel="noreferrer">{t(lang, "creatorLabel")}</a>
          <a className="group-badge" href="https://github.com/sidewestbacker/pq-marketplace" target="_blank" rel="noreferrer">{t(lang, "githubRepo")}</a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
