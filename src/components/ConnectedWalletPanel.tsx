"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { t, type Lang } from "@/lib/i18n";
import {
  cakeBitcoinUri,
  cakeMoneroUri,
  formatFiat,
  type FiatQuote,
  type SpotRates,
} from "@/lib/money";
import {
  backpackDeepLink,
  connectSolanaWallet,
  detectSolanaWallets,
  disconnectSolanaWallet,
  isValidSolanaAddress,
} from "@/lib/solana-wallet";
import {
  ARBITRUM_CHAIN_ID,
  chainLabel,
  connectEvmWallet,
  evmWalletAvailable,
  fetchEvmBalances,
  sendArbitrumUsdc,
  switchToArbitrum,
} from "@/lib/evm-wallet";
import { SUPPORT_ARBITRUM_USDC } from "@/lib/donations";
import { copyToClipboard, openExternalUrl } from "@/lib/telegram-webapp";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

type Props = {
  lang: Lang;
  marketplaceSolanaAddress?: string | null;
  xmrAddress?: string | null;
  btcAddress?: string | null;
  cakeWalletAddress?: string | null;
  cakeWalletChain?: string | null;
  rates: SpotRates | null;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
};

type SolState = {
  address: string;
  walletName: string;
  isExternal: boolean;
  sol: string;
  fiat: FiatQuote | null;
  loading: boolean;
};

type EvmState = {
  address: string;
  walletName: string;
  chainId: string;
  eth: string;
  usdc: string;
  loading: boolean;
};

export function ConnectedWalletPanel({
  lang,
  marketplaceSolanaAddress,
  xmrAddress,
  btcAddress,
  cakeWalletAddress,
  cakeWalletChain,
  rates,
  onNotice,
  onError,
}: Props) {
  const [solState, setSolState] = useState<SolState | null>(null);
  const [evmState, setEvmState] = useState<EvmState | null>(null);
  const [manualSol, setManualSol] = useState("");
  const [hasSolExt, setHasSolExt] = useState(false);
  const [hasEvmExt, setHasEvmExt] = useState(false);
  const [usdcTo, setUsdcTo] = useState(SUPPORT_ARBITRUM_USDC || "");
  const [usdcAmount, setUsdcAmount] = useState("10");
  const [xmrQr, setXmrQr] = useState("");
  const [btcQr, setBtcQr] = useState("");

  useEffect(() => {
    const wallets = detectSolanaWallets();
    setHasSolExt(wallets.some((w) => w.available));
    setHasEvmExt(evmWalletAvailable());
  }, []);

  async function refreshSolBalance(address: string, walletName: string, isExternal: boolean) {
    setSolState((prev) => ({
      address,
      walletName,
      isExternal,
      sol: prev?.address === address ? prev.sol : "—",
      fiat: prev?.address === address ? prev.fiat : null,
      loading: true,
    }));
    try {
      const res = await fetch(`/api/wallet/balance?address=${encodeURIComponent(address)}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as { sol?: string; fiat?: FiatQuote; error?: string };
      if (!res.ok) throw new Error(data.error || "balance_failed");
      setSolState({
        address,
        walletName,
        isExternal,
        sol: data.sol ?? "0.000000",
        fiat: data.fiat ?? null,
        loading: false,
      });
    } catch (err: unknown) {
      setSolState((prev) => (prev ? { ...prev, loading: false } : null));
      onError(err instanceof Error ? err.message : "balance_failed");
    }
  }

  useEffect(() => {
    if (!solState && marketplaceSolanaAddress) {
      refreshSolBalance(marketplaceSolanaAddress, t(lang, "marketplaceWallet"), false).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketplaceSolanaAddress]);

  useEffect(() => {
    if (!xmrAddress) {
      setXmrQr("");
      return;
    }
    QRCode.toDataURL(cakeMoneroUri(xmrAddress), {
      margin: 2,
      width: 320,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then(setXmrQr)
      .catch(() => setXmrQr(""));
  }, [xmrAddress]);

  useEffect(() => {
    if (!btcAddress) {
      setBtcQr("");
      return;
    }
    QRCode.toDataURL(cakeBitcoinUri(btcAddress), {
      margin: 2,
      width: 320,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then(setBtcQr)
      .catch(() => setBtcQr(""));
  }, [btcAddress]);

  async function handleConnectSolana(preferred: "backpack" | "auto") {
    try {
      const connected = await connectSolanaWallet(preferred);
      await refreshSolBalance(connected.address, connected.walletName, true);
      onNotice(`${connected.walletName}: ${connected.address.slice(0, 6)}…${connected.address.slice(-4)}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "wallet_missing";
      onError(msg);
    }
  }

  async function handleDisconnectSolana() {
    await disconnectSolanaWallet("auto").catch(() => undefined);
    if (marketplaceSolanaAddress) {
      await refreshSolBalance(marketplaceSolanaAddress, t(lang, "marketplaceWallet"), false);
    } else {
      setSolState(null);
    }
  }

  async function handleConnectEvm() {
    try {
      const connected = await connectEvmWallet(true);
      setEvmState({
        address: connected.address,
        walletName: connected.walletName,
        chainId: connected.chainId,
        eth: "—",
        usdc: "—",
        loading: true,
      });
      const balances = await fetchEvmBalances(connected.address, connected.chainId);
      setEvmState({
        address: connected.address,
        walletName: connected.walletName,
        chainId: connected.chainId,
        eth: balances.eth,
        usdc: balances.usdc,
        loading: false,
      });
      onNotice(`${connected.walletName}: ${connected.address.slice(0, 6)}…${connected.address.slice(-4)}`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "wallet_missing");
    }
  }

  async function handleSwitchArbitrum() {
    if (!evmState) return;
    try {
      const nextChain = await switchToArbitrum();
      const balances = await fetchEvmBalances(evmState.address, nextChain);
      setEvmState({
        ...evmState,
        chainId: nextChain,
        eth: balances.eth,
        usdc: balances.usdc,
        loading: false,
      });
      onNotice("Arbitrum One (0xa4b1)");
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "switch_failed");
    }
  }

  async function handleSendUsdc() {
    if (!evmState) return;
    try {
      const txHash = await sendArbitrumUsdc(evmState.address, usdcTo, Number(usdcAmount));
      onNotice(`${t(lang, "txSent")}: ${txHash.slice(0, 10)}…`);
      const balances = await fetchEvmBalances(evmState.address, ARBITRUM_CHAIN_ID);
      setEvmState((prev) => (prev ? { ...prev, chainId: ARBITRUM_CHAIN_ID, eth: balances.eth, usdc: balances.usdc } : prev));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "tx_failed");
    }
  }

  const copyText = (value: string) => {
    if (!value) return;
    copyToClipboard(value).then((ok) => { if (ok) onNotice(t(lang, "copied")); }).catch(() => undefined);
  };

  return (
    <div id="wallet-panel" className="stack">
      {/* Full Solana Wallet Card (Backpack / Phantom / Solflare + Marketplace Solana) */}
      <Card>
        <CardContent className="stack pad">
          <div className="meta">
            <strong>{t(lang, "solanaWalletCard")}</strong>
            <Badge variant="outline">
              {solState ? solState.walletName : "Solana"}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => handleConnectSolana("backpack")}>
              {t(lang, "connectBackpackSol")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleConnectSolana("auto")}>
              {t(lang, "phantomSolflare")}
            </Button>
          </div>
          {solState && (
            <div className="stack">
              <p className="small muted">
                {t(lang, "connectedVia")}: <strong>{solState.walletName}</strong>
              </p>
              <p className="mono">{solState.address}</p>
              <p className="small">
                <strong>{t(lang, "solBalance")}:</strong> {solState.loading ? "…" : `${solState.sol} SOL`}
              </p>
              {solState.fiat && (
                <p className="small muted">{formatFiat(solState.fiat)}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copyText(solState.address)}>
                  {t(lang, "copyAddress")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => refreshSolBalance(solState.address, solState.walletName, solState.isExternal)}
                >
                  {t(lang, "refreshBalance")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openExternalUrl(`https://solscan.io/account/${solState.address}`)}
                >
                  {t(lang, "solscanLink")}
                </Button>
                {solState.isExternal && (
                  <Button size="sm" variant="outline" onClick={() => handleDisconnectSolana()}>
                    {t(lang, "disconnect")}
                  </Button>
                )}
              </div>
            </div>
          )}
          {!hasSolExt && (
            <div className="stack">
              <p className="small muted">{t(lang, "mobileWalletHint")}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => openExternalUrl(backpackDeepLink())}>
                  {t(lang, "openBackpackApp")}
                </Button>
              </div>
              <div className="flex gap-2">
                <Input
                  value={manualSol}
                  onChange={(e) => setManualSol(e.target.value)}
                  placeholder={t(lang, "manualSolAddress")}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (!isValidSolanaAddress(manualSol)) {
                      onError("invalid_solana_address");
                      return;
                    }
                    refreshSolBalance(manualSol.trim(), "Backpack (Sync)", true).catch(() => undefined);
                    setManualSol("");
                  }}
                >
                  {t(lang, "syncAddress")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Backpack EVM Wallet Card (Arbitrum / Ethereum) */}
      <Card>
        <CardContent className="stack pad">
          <div className="meta">
            <strong>{t(lang, "evmWalletCard")}</strong>
            <Badge variant="outline">
              {evmState ? chainLabel(evmState.chainId) : "Arbitrum / ETH"}
            </Badge>
          </div>
          {!evmState ? (
            <div className="stack">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => handleConnectEvm()}>
                  {t(lang, "connectBackpackEvm")}
                </Button>
                {!hasEvmExt && (
                  <a className="group-badge" href={backpackDeepLink()} target="_blank" rel="noreferrer">
                    {t(lang, "openBackpackApp")}
                  </a>
                )}
              </div>
              {!hasEvmExt && <p className="small muted">{t(lang, "mobileWalletHint")}</p>}
            </div>
          ) : (
            <div className="stack">
              <p className="small muted">
                {t(lang, "connectedVia")}: <strong>{evmState.walletName}</strong> · {t(lang, "activeNetwork")}:{" "}
                <strong>{chainLabel(evmState.chainId)}</strong>
              </p>
              <p className="mono">{evmState.address}</p>
              <p className="small">
                {t(lang, "ethBalance")}: <strong>{evmState.loading ? "…" : `${evmState.eth} ETH`}</strong> ·{" "}
                {t(lang, "usdcBalance")}: <strong>{evmState.loading ? "…" : `${evmState.usdc} USDC`}</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copyText(evmState.address)}>
                  {t(lang, "copyAddress")}
                </Button>
                {evmState.chainId.toLowerCase() !== ARBITRUM_CHAIN_ID && (
                  <Button size="sm" onClick={() => handleSwitchArbitrum()}>
                    {t(lang, "switchToArbitrum")}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setEvmState(null)}>
                  {t(lang, "disconnect")}
                </Button>
              </div>
              <Separator />
              <div className="stack">
                <span className="small muted">{t(lang, "sendUsdcArbitrum")}</span>
                <Input
                  value={usdcTo}
                  onChange={(e) => setUsdcTo(e.target.value)}
                  placeholder={t(lang, "usdcRecipientPlaceholder")}
                />
                <div className="flex gap-2">
                  <Input
                    inputMode="decimal"
                    value={usdcAmount}
                    onChange={(e) => setUsdcAmount(e.target.value)}
                    placeholder={t(lang, "usdcAmountPlaceholder")}
                  />
                  <Button size="sm" onClick={() => handleSendUsdc()}>
                    USDC
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cake Wallet (XMR & BTC) + Cake Pay Card */}
      <Card>
        <CardContent className="stack pad">
          <div className="meta">
            <strong>{t(lang, "cakeWalletSync")}</strong>
            <Badge variant="outline">XMR · BTC · Cake Pay</Badge>
          </div>
          {cakeWalletAddress && (
            <div className="stack">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">{t(lang, "cakeLoginVerifiedBadge")}</Badge>
                {cakeWalletChain && <Badge variant="outline">{cakeWalletChain.toUpperCase()}</Badge>}
              </div>
              <p className="mono">{cakeWalletAddress}</p>
            </div>
          )}
          <p className="small muted">{t(lang, "cakeWalletHint")}</p>
          {rates && (
            <div className="stack">
              <span className="small muted">{t(lang, "liveRates")} ({rates.source})</span>
              <p className="small">
                <strong>1 BTC:</strong> {Math.round(rates.eurPerBtc).toLocaleString()} EUR ·{" "}
                {Math.round(rates.usdPerBtc).toLocaleString()} USD ·{" "}
                {Math.round(rates.plnPerBtc).toLocaleString()} PLN
              </p>
              {rates.eurPerXmr && (
                <p className="small">
                  <strong>1 XMR:</strong> {rates.eurPerXmr.toFixed(2)} EUR ·{" "}
                  {(rates.usdPerXmr ?? 0).toFixed(2)} USD ·{" "}
                  {(rates.plnPerXmr ?? 0).toFixed(2)} PLN
                </p>
              )}
            </div>
          )}
          {xmrAddress && (
            <>
              <Separator />
              <div className="stack">
                <strong>Monero (XMR) · Cake Wallet</strong>
                <div className="qr-card">
                  {xmrQr ? <img src={xmrQr} alt="Monero Cake Wallet QR" /> : <span>QR</span>}
                  <strong>monero:</strong>
                </div>
                <p className="mono">{xmrAddress}</p>
                <div className="flex flex-wrap gap-2">
                  <a className="group-badge" href={cakeMoneroUri(xmrAddress)}>
                    {t(lang, "openInCakeWallet")} (XMR)
                  </a>
                  <Button size="sm" variant="outline" onClick={() => copyText(xmrAddress)}>
                    {t(lang, "copyAddress")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copyText(cakeMoneroUri(xmrAddress))}>
                    {t(lang, "copyUri")}
                  </Button>
                </div>
              </div>
            </>
          )}
          {btcAddress && (
            <>
              <Separator />
              <div className="stack">
                <strong>Bitcoin (BTC) · Cake Wallet</strong>
                <div className="qr-card">
                  {btcQr ? <img src={btcQr} alt="Bitcoin Cake Wallet QR" /> : <span>QR</span>}
                  <strong>bitcoin:</strong>
                </div>
                <p className="mono">{btcAddress}</p>
                <div className="flex flex-wrap gap-2">
                  <a className="group-badge" href={cakeBitcoinUri(btcAddress)}>
                    {t(lang, "openInCakeWallet")} (BTC)
                  </a>
                  <Button size="sm" variant="outline" onClick={() => copyText(btcAddress)}>
                    {t(lang, "copyAddress")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copyText(cakeBitcoinUri(btcAddress))}>
                    {t(lang, "copyUri")}
                  </Button>
                </div>
              </div>
            </>
          )}
          <Separator />
          <div id="cake-pay-panel" className="stack">
            <div className="meta">
              <strong>{t(lang, "cakePayTitle")}</strong>
              <Badge variant="outline">150,000+</Badge>
            </div>
            <p className="small muted">{t(lang, "cakePayHint")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => openExternalUrl("https://cakepay.com")}>
                {t(lang, "cakePayOpen")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => openExternalUrl("cakewallet://")}>
                {t(lang, "cakeLoginOpenApp")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
