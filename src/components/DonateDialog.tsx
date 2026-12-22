"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ADMIN_ECASH, ADMIN_LIGHTNING, ADMIN_NPUB, ADMIN_RECEIVING_MINT } from "@/lib/donations";
import { t, type Lang } from "@/lib/i18n";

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
  const ecashQr = useQr(open ? ADMIN_ECASH : "");
  const npubQr = useQr(open ? ADMIN_NPUB : "");
  const lightningQr = useQr(open ? `lightning:${ADMIN_LIGHTNING}` : "");

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
    onCopied();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t(lang, "close")}>
        <DialogHeader>
          <DialogTitle>{t(lang, "donateTitle")}</DialogTitle>
          <DialogDescription>{t(lang, "donateHint")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="ecash">
          <TabsList>
            <TabsTrigger value="ecash">{t(lang, "ecashTab")}</TabsTrigger>
            <TabsTrigger value="lightning">{t(lang, "lightningTab")}</TabsTrigger>
          </TabsList>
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
      </DialogContent>
    </Dialog>
  );
}
