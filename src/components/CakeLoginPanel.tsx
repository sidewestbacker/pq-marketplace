"use client";

import { useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { copyToClipboard, openExternalUrl } from "@/lib/telegram-webapp";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Chain = "btc" | "evm" | "solana";

type Props = {
  lang: Lang;
  onSuccess: () => Promise<void> | void;
  onNotice: (msg: string) => void;
};

export function CakeLoginPanel({ lang, onSuccess, onNotice }: Props) {
  const [chain, setChain] = useState<Chain>("btc");
  const [address, setAddress] = useState("");
  const [xmrAddress, setXmrAddress] = useState("");
  const [challenge, setChallenge] = useState<{
    challengeId: string;
    message: string;
    address: string;
    chain: Chain;
    expiresAt: string;
  } | null>(null);
  const [signature, setSignature] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function formatErr(code: string) {
    if (code === "btc_taproot_unsupported") return t(lang, "btcTaprootUnsupported");
    if (code === "invalid_signature") return t(lang, "invalidSignature");
    if (code === "invalid_xmr_address") return t(lang, "invalidXmrAddress");
    if (code === "invalid_btc_address") return t(lang, "invalidBtcAddress");
    if (code === "rate_limited") return t(lang, "rateLimited");
    return code;
  }

  async function requestChallenge() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/cake/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chain, address: address.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        challengeId?: string;
        message?: string;
        address?: string;
        chain?: Chain;
        expiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.challengeId || !data.message) {
        throw new Error(data.error || "challenge_failed");
      }
      setChallenge({
        challengeId: data.challengeId,
        message: data.message,
        address: data.address || address.trim(),
        chain: data.chain || chain,
        expiresAt: data.expiresAt || "",
      });
      setSignature("");
    } catch (err: unknown) {
      setError(formatErr(err instanceof Error ? err.message : "challenge_failed"));
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndLogin() {
    if (!challenge) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/cake/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          signature: signature.trim(),
          xmrAddress: xmrAddress.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "invalid_signature");
      }
      onNotice(t(lang, "cakeLoginSuccess"));
      await onSuccess();
    } catch (err: unknown) {
      setError(formatErr(err instanceof Error ? err.message : "invalid_signature"));
    } finally {
      setBusy(false);
    }
  }

  const placeholder =
    chain === "btc"
      ? t(lang, "cakeLoginAddressPlaceholderBtc")
      : chain === "evm"
        ? t(lang, "cakeLoginAddressPlaceholderEvm")
        : t(lang, "cakeLoginAddressPlaceholderSol");

  return (
    <div className="stack">
      <div className="flex items-center justify-between gap-2">
        <strong>{t(lang, "cakeLoginTitle")}</strong>
        <Badge variant="outline">BTC · EVM · SOL</Badge>
      </div>
      <p className="small muted">{t(lang, "cakeLoginHint")}</p>

      <div className="stack">
        <span className="small muted">{t(lang, "cakeLoginChain")}</span>
        <div className="tabs">
          <button
            type="button"
            className={chain === "btc" ? "on" : ""}
            onClick={() => {
              setChain("btc");
              setChallenge(null);
              setError("");
            }}
          >
            Bitcoin (BTC)
          </button>
          <button
            type="button"
            className={chain === "evm" ? "on" : ""}
            onClick={() => {
              setChain("evm");
              setChallenge(null);
              setError("");
            }}
          >
            EVM (0x)
          </button>
          <button
            type="button"
            className={chain === "solana" ? "on" : ""}
            onClick={() => {
              setChain("solana");
              setChallenge(null);
              setError("");
            }}
          >
            Solana
          </button>
        </div>
      </div>

      <label>
        {t(lang, "cakeLoginAddress")}
        <Input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={placeholder}
        />
      </label>

      <label>
        {t(lang, "cakeLoginXmrOptional")}
        <Input
          value={xmrAddress}
          onChange={(e) => setXmrAddress(e.target.value)}
          placeholder={t(lang, "xmrAddressPlaceholder")}
        />
      </label>

      <Button disabled={busy || !address.trim()} onClick={() => requestChallenge()}>
        {t(lang, "cakeLoginGetChallenge")}
      </Button>

      {challenge && (
        <div className="card pad stack">
          <p className="small muted">{t(lang, "cakeLoginSteps")}</p>
          <pre className="mono" style={{ whiteSpace: "pre-wrap", fontSize: "0.72rem", margin: 0 }}>
            {challenge.message}
          </pre>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                copyToClipboard(challenge.message)
                  .then((ok) => { if (ok) onNotice(t(lang, "copied")); })
                  .catch(() => undefined)
              }
            >
              {t(lang, "cakeLoginCopyMsg")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => openExternalUrl("cakewallet://")}>
              {t(lang, "cakeLoginOpenApp")}
            </Button>
          </div>

          <label>
            {t(lang, "cakeLoginSignature")}
            <Textarea
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder={t(lang, "cakeLoginSignaturePlaceholder")}
            />
          </label>

          <Button disabled={busy || signature.trim().length < 20} onClick={() => verifyAndLogin()}>
            {t(lang, "cakeLoginSubmit")}
          </Button>
        </div>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}
