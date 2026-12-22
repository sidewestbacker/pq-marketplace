"use client";

import { useEffect, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { formatFiat, type FiatQuote } from "@/lib/money";

type AdminSection = "overview" | "escrow" | "listings" | "communities" | "users" | "wallets" | "token" | "fees" | "bot";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "request_failed");
  return data;
}

export function AdminPanel({ lang, onNotice, onError }: { lang: Lang; onNotice: (value: string) => void; onError: (value: string) => void }) {
  const [section, setSection] = useState<AdminSection>("overview");
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [escrows, setEscrows] = useState<Array<Record<string, unknown>>>([]);
  const [listings, setListings] = useState<Array<Record<string, unknown>>>([]);
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [locations, setLocations] = useState<Array<{ id: string; region: string; city: string }>>([]);
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [fees, setFees] = useState<Record<string, unknown> | null>(null);
  const [bot, setBot] = useState<Record<string, unknown> | null>(null);
  const [query, setQuery] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [mergeId, setMergeId] = useState("");
  const [wallets, setWallets] = useState<Array<Record<string, unknown>>>([]);
  const [walletTotals, setWalletTotals] = useState({ wallets: 0, sol: 0, pqm: 0, sats: 0, satsFiat: null as FiatQuote | null });
  const [walletsRefreshing, setWalletsRefreshing] = useState(false);
  const [audit, setAudit] = useState<Array<Record<string, unknown>>>([]);
  const [token, setToken] = useState<Record<string, unknown> | null>(null);
  const [walletForm, setWalletForm] = useState({ userId: "", amount: "1000", toUserId: "", destination: "", chainAmount: "0.01", note: "" });
  const [tokenForm, setTokenForm] = useState({ amount: "100000", userId: "", toUserId: "", erc20: "", spl: "", founderFeePercent: "5", founderMin: "100000", councilMin: "500000", sovereignMin: "1000000" });

  async function loadWallets(live: boolean) {
    const data = await api<{ wallets: Array<Record<string, unknown>>; totals?: { wallets: number; sol: number; pqm: number; sats: number; satsFiat?: FiatQuote }; audit: Array<Record<string, unknown>> }>(`/api/admin/wallets?refresh=${live ? "1" : "0"}`);
    setWallets(data.wallets);
    setWalletTotals({
      wallets: data.totals?.wallets ?? data.wallets.length,
      sol: data.totals?.sol ?? 0,
      pqm: data.totals?.pqm ?? 0,
      sats: data.totals?.sats ?? 0,
      satsFiat: data.totals?.satsFiat ?? null,
    });
    setAudit(data.audit);
  }

  async function refreshLiveWallets() {
    setWalletsRefreshing(true);
    try {
      await loadWallets(true);
    } finally {
      setWalletsRefreshing(false);
    }
  }

  async function refresh() {
    if (section === "overview") {
      setOverview(await api("/api/admin/overview"));
      await loadWallets(false);
      refreshLiveWallets().catch((err: Error) => onError(err.message));
    }
    if (section === "escrow") setEscrows((await api<{ escrows: Array<Record<string, unknown>> }>("/api/admin/escrows")).escrows);
    if (section === "listings") setListings((await api<{ listings: Array<Record<string, unknown>> }>(`/api/admin/listings?q=${encodeURIComponent(query)}`)).listings);
    if (section === "communities") {
      const data = await api<{ groups: Array<Record<string, unknown>>; locations: Array<{ id: string; region: string; city: string }> }>("/api/admin/communities");
      setGroups(data.groups);
      setLocations(data.locations);
    }
    if (section === "users") setUsers((await api<{ users: Array<Record<string, unknown>> }>(`/api/admin/users?q=${encodeURIComponent(query)}`)).users);
    if (section === "wallets") {
      await loadWallets(false);
      refreshLiveWallets().catch((err: Error) => onError(err.message));
    }
    if (section === "token") {
      const data = await api<Record<string, unknown>>("/api/admin/token");
      setToken(data);
      const tiers = Array.isArray(data.tiers) ? data.tiers as Array<{ id?: string; min?: number }> : [];
      const minOf = (id: string, fallback: string) => String(tiers.find((tier) => tier.id === id)?.min ?? fallback);
      setTokenForm((current) => ({
        ...current,
        spl: String(data.solanaMint ?? data.spl ?? ""),
        founderFeePercent: String(data.founderFeePercent ?? 5),
        founderMin: minOf("founder", "100000"),
        councilMin: minOf("council", "500000"),
        sovereignMin: minOf("sovereign", "1000000"),
      }));
    }
    if (section === "fees") setFees(await api("/api/admin/fees"));
    if (section === "bot") setBot(await api("/api/bot/status"));
  }

  useEffect(() => {
    refresh().catch((err: Error) => onError(err.message));
  }, [section]);

  const stats = (overview?.stats ?? {}) as Record<string, number>;
  const mint = ((section === "fees" ? fees?.mint : overview?.mint) ?? {}) as Record<string, unknown>;

  function accountLabel(wallet: Record<string, unknown>) {
    const username = wallet.username ? `@${String(wallet.username)}` : "";
    const telegramId = wallet.telegramId ? String(wallet.telegramId) : "";
    return [username, telegramId].filter(Boolean).join(" · ") || String(wallet.id);
  }

  const walletsBoard = (
    <div className="stack">
      <h3>{t(lang, "allWallets")}</h3>
      <p className="small muted">{t(lang, "allWalletsHint")}</p>
      <div className="wallet-totals">
        <div className="card pad stack"><span className="small muted">{t(lang, "allWallets")}</span><strong>{walletTotals.wallets}</strong></div>
        <div className="card pad stack"><span className="small muted">{t(lang, "solLive")}</span><strong>{walletTotals.sol.toFixed(6)}</strong></div>
        <div className="card pad stack"><span className="small muted">{t(lang, "pqmBalance")}</span><strong>{walletTotals.pqm} PQM</strong></div>
        <div className="card pad stack"><span className="small muted">{t(lang, "satsBalance")}</span><strong>{walletTotals.sats} sats</strong>{walletTotals.satsFiat ? <span className="small muted">{formatFiat(walletTotals.satsFiat)}</span> : null}</div>
      </div>
      <p className="small muted">{t(lang, "walletTotals")}</p>
      <button className="primary" onClick={() => refreshLiveWallets().catch((err: Error) => onError(err.message))}>{t(lang, "refreshBalances")}</button>
      {walletsRefreshing && <p className="small muted">{t(lang, "refreshBalances")}…</p>}
      <div className="wallet-table-wrap">
        <table className="wallet-table">
          <thead>
            <tr>
              <th>{t(lang, "walletName")}</th>
              <th>Solana</th>
              <th>{t(lang, "beyWallet")}</th>
              <th>{t(lang, "solLive")}</th>
              <th>PQM</th>
              <th>sats</th>
              <th>{t(lang, "statusBadge")}</th>
            </tr>
          </thead>
          <tbody>
            {wallets.map((wallet) => (
              <tr key={String(wallet.id)}>
                <td data-label={t(lang, "walletName")}>
                  <strong>{String(wallet.displayName)}</strong>
                  <div className="small muted">{accountLabel(wallet)}</div>
                </td>
                <td data-label="Solana">
                  <div className="wallet-copy">
                    <span className="mono">{String(wallet.solanaAddress ?? "—")}</span>
                    {wallet.solanaAddress ? (
                      <button className="ghost" onClick={() => navigator.clipboard.writeText(String(wallet.solanaAddress)).then(() => onNotice(t(lang, "copied"))).catch((err: Error) => onError(err.message))}>{t(lang, "copyAddress")}</button>
                    ) : null}
                  </div>
                </td>
                <td data-label={t(lang, "beyWallet")}>
                  {wallet.beyWallet ? (
                    <div className="stack">
                      <span>{String(wallet.beyWallet)}</span>
                      <span className="small muted">{t(lang, "unverifiedPayment")}</span>
                    </div>
                  ) : t(lang, "noBeyWallet")}
                </td>
                <td data-label={t(lang, "solLive")}>{String(wallet.solBalance || "—")}</td>
                <td data-label="PQM">{String(wallet.pqmBalance ?? 0)}</td>
                <td data-label="sats">{String(wallet.satsBalance ?? 0)}{wallet.satsFiat ? <div className="small muted">{formatFiat(wallet.satsFiat as FiatQuote)}</div> : null}</td>
                <td data-label={t(lang, "statusBadge")}>
                  <div className="stack">
                    <span className="status">{wallet.frozen ? t(lang, "walletFrozen") : t(lang, "walletActive")}</span>
                    <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: wallet.frozen ? "unfreeze" : "freeze", userId: wallet.id }) }).then(refresh).catch((err: Error) => onError(err.message))}>{wallet.frozen ? t(lang, "unfreezeWallet") : t(lang, "freezeWallet")}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <section className="stack panel admin-panel">
      <h2>{t(lang, "adminPanel")}</h2>
      <div className="tabs">
        {([
          ["overview", "overview"],
          ["escrow", "disputesKpi"],
          ["listings", "listingsMod"],
          ["communities", "communitiesAdmin"],
          ["users", "usersAdmin"],
          ["wallets", "walletsAdmin"],
          ["token", "tokenAdmin"],
          ["fees", "feesMint"],
          ["bot", "botGroup"],
        ] as Array<[AdminSection, Parameters<typeof t>[1]]>).map(([id, key]) => (
          <button key={id} className={section === id ? "on" : ""} onClick={() => setSection(id)}>{t(lang, key)}</button>
        ))}
      </div>

      {section === "overview" && (
        <div className="stack">
          <div className="kpi-grid">
            {[
              ["usersKpi", stats.users],
              ["listingsKpi", stats.listings],
              ["groupsKpi", stats.groups],
              ["placesKpi", `${stats.regions ?? 0} / ${stats.cities ?? 0}`],
              ["lockedKpi", `${stats.lockedSats ?? 0} sats`],
              ["completedKpi", stats.completed],
              ["feesKpi", `${stats.feeSats ?? 0} sats`],
              ["disputesKpi", stats.disputes],
            ].map(([key, value]) => (
              <div key={String(key)} className="card pad stack">
                <span className="small muted">{t(lang, key as Parameters<typeof t>[1])}</span>
                <strong>{String(value ?? 0)}</strong>
              </div>
            ))}
          </div>
          {overview?.stats && typeof overview.stats === "object" ? (
            <p className="small muted">
              {t(lang, "lockedKpi")}: {String((overview.stats as { lockedSats?: number }).lockedSats ?? 0)} sats
              {(overview.stats as { lockedFiat?: FiatQuote }).lockedFiat ? ` · ${formatFiat((overview.stats as { lockedFiat: FiatQuote }).lockedFiat)}` : ""}
              {" · "}
              {t(lang, "feesKpi")}: {String((overview.stats as { feeSats?: number }).feeSats ?? 0)} sats
              {(overview.stats as { feeFiat?: FiatQuote }).feeFiat ? ` · ${formatFiat((overview.stats as { feeFiat: FiatQuote }).feeFiat)}` : ""}
            </p>
          ) : null}
          <p className="small muted">{String(overview?.feeAddress ?? "admin@bey.cash")} · {t(lang, "mintManual")}</p>
          {walletsBoard}
        </div>
      )}

      {section === "escrow" && escrows.map((escrow) => (
        <article key={String(escrow.id)} className="card pad stack">
          <div className="meta"><span>{String(escrow.orderId)}</span><span className="status">{String(escrow.state)}</span></div>
          <strong>{String(escrow.title)}</strong>
          <span className="small">{String(escrow.buyer)} → {String(escrow.seller)} · {String(escrow.priceSats)} sats{escrow.fiat ? ` · ${formatFiat(escrow.fiat as FiatQuote)}` : ""}</span>
          <span className="small muted">{t(lang, "sellerShare")}: {String(escrow.sellerSats)} sats{escrow.sellerFiat ? ` · ${formatFiat(escrow.sellerFiat as FiatQuote)}` : ""} · {t(lang, "platformFee")}: {String(escrow.feeSats)} sats{escrow.feeFiat ? ` · ${formatFiat(escrow.feeFiat as FiatQuote)}` : ""}</span>
          {escrow.paymentNote ? <span className="small muted">{String(escrow.paymentNote)}</span> : null}
          {Array.isArray(escrow.timeline) && (escrow.timeline as Array<Record<string, unknown>>).map((event, index) => (
            <span key={index} className="small muted">{String(event.action)} · {String(event.to_state)} · {String(event.detail ?? "")}</span>
          ))}
          {escrow.state === "payment_submitted" && (
            <button className="primary" onClick={() => api("/api/admin/escrows", { method: "POST", body: JSON.stringify({ orderId: escrow.orderId, action: "confirm_payment" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "confirmPaymentReceived")}</button>
          )}
          {(escrow.state === "disputed" || escrow.state === "delivered") && (
            <button className="primary" onClick={() => api("/api/admin/escrows", { method: "POST", body: JSON.stringify({ orderId: escrow.orderId, action: "release" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "adminRelease")}</button>
          )}
          {escrow.state === "disputed" && (
            <button className="danger" onClick={() => api("/api/admin/escrows", { method: "POST", body: JSON.stringify({ orderId: escrow.orderId, action: "refund" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "adminRefund")}</button>
          )}
        </article>
      ))}

      {section === "listings" && (
        <>
          <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, "search")} />
          <button className="ghost" onClick={() => refresh().catch((err: Error) => onError(err.message))}>{t(lang, "search")}</button>
          {listings.map((listing) => (
            <article key={String(listing.id)} className="card pad stack">
              <strong>{String(listing.titlePl)}</strong>
              <span className="small">{String(listing.city ?? "")}{listing.city && listing.region ? ", " : ""}{String(listing.region ?? "")}</span>
              <span className="small muted">{String(listing.status)} · {String(listing.priceSats)} sats{listing.fiat ? ` · ${formatFiat(listing.fiat as FiatQuote)}` : ""} {listing.featured ? `· ${t(lang, "featured")}` : ""}</span>
              <div className="row">
                <button className="ghost" onClick={() => api("/api/admin/listings", { method: "PATCH", body: JSON.stringify({ id: listing.id, featured: !listing.featured }) }).then(refresh)}>{listing.featured ? t(lang, "unfeature") : t(lang, "feature")}</button>
                <button className="ghost" onClick={() => api("/api/admin/listings", { method: "PATCH", body: JSON.stringify({ id: listing.id, status: listing.status === "paused" ? "active" : "paused" }) }).then(refresh)}>{listing.status === "paused" ? t(lang, "resume") : t(lang, "pause")}</button>
              </div>
              <button className="danger" onClick={() => api("/api/admin/listings", { method: "PATCH", body: JSON.stringify({ id: listing.id, delete: true }) }).then(refresh)}>{t(lang, "remove")}</button>
            </article>
          ))}
        </>
      )}

      {section === "communities" && (
        <>
          {groups.map((group) => (
            <article key={String(group.id)} className="card pad stack">
              <strong>{String(group.name)}</strong>
              <span className="small">{String(group.city)}, {String(group.region)} · {String(group.memberCount)} {t(lang, "members")}</span>
              <div className="row">
                <button className="ghost" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "group", id: group.id, verified: !group.verified }) }).then(refresh)}>{group.verified ? t(lang, "unverify") : t(lang, "verify")}</button>
                <button className="danger" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "group", id: group.id, delete: true }) }).then(refresh)}>{t(lang, "remove")}</button>
              </div>
            </article>
          ))}
          {locations.map((place) => (
            <article key={place.id} className="card pad stack">
              <span>{place.city}, {place.region}</span>
              <input className="field" value={mergeId} onChange={(e) => setMergeId(e.target.value)} placeholder={t(lang, "merge")} />
              <div className="row">
                <button className="ghost" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "location", id: place.id, mergeId }) }).then(refresh)}>{t(lang, "merge")}</button>
                <button className="danger" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "location", id: place.id, delete: true }) }).then(refresh)}>{t(lang, "remove")}</button>
              </div>
            </article>
          ))}
        </>
      )}

      {section === "users" && (
        <>
          <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, "search")} />
          <button className="ghost" onClick={() => refresh().catch((err: Error) => onError(err.message))}>{t(lang, "search")}</button>
          {users.map((user) => (
            <article key={String(user.id)} className="card pad stack">
              <strong>{String(user.displayName)}</strong>
              <span className="small muted">{user.username ? `@${String(user.username)}` : String(user.id)} {user.verified ? `· ${t(lang, "verify")}` : ""} {user.banned ? `· ${t(lang, "ban")}` : ""}</span>
              <span className="small">{t(lang, "publicWallets")}</span>
              <span className="mono">Solana {String(user.solanaAddress ?? "—")}</span>
              <div className="row">
                <button className="ghost" onClick={() => api("/api/admin/users", { method: "PATCH", body: JSON.stringify({ id: user.id, verified: !user.verified }) }).then(refresh)}>{user.verified ? t(lang, "unverify") : t(lang, "verify")}</button>
                <button className="danger" onClick={() => api("/api/admin/users", { method: "PATCH", body: JSON.stringify({ id: user.id, banned: !user.banned }) }).then(refresh)}>{user.banned ? t(lang, "unban") : t(lang, "ban")}</button>
              </div>
            </article>
          ))}
        </>
      )}

      {section === "wallets" && (
        <>
          {walletsBoard}
          <div className="card pad stack">
            <label>{t(lang, "walletName")}
              <select className="field" value={walletForm.userId} onChange={(e) => setWalletForm({ ...walletForm, userId: e.target.value })}>
                <option value="">{t(lang, "walletName")}</option>
                {wallets.map((wallet) => <option key={String(wallet.id)} value={String(wallet.id)}>{String(wallet.displayName)} · {accountLabel(wallet)}</option>)}
              </select>
            </label>
            <label>{t(lang, "amount")}<input className="field" value={walletForm.amount} onChange={(e) => setWalletForm({ ...walletForm, amount: e.target.value })} /></label>
            <label>{t(lang, "transferTo")}<input className="field" value={walletForm.toUserId} onChange={(e) => setWalletForm({ ...walletForm, toUserId: e.target.value })} placeholder="pqm_treasury" /></label>
            <div className="row">
              <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "adjust_sats", userId: walletForm.userId, amount: Number(walletForm.amount), direction: "credit" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "credit")} sats</button>
              <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "adjust_pqm", userId: walletForm.userId, amount: Number(walletForm.amount), direction: "credit" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "credit")} PQM</button>
            </div>
            <div className="row">
              <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "adjust_sats", userId: walletForm.userId, amount: Number(walletForm.amount), direction: "debit" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "debit")} sats</button>
              <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "adjust_pqm", userId: walletForm.userId, amount: Number(walletForm.amount), direction: "debit" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "debit")} PQM</button>
            </div>
            <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "transfer_sats", userId: walletForm.userId, toUserId: walletForm.toUserId, amount: Number(walletForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "transferTo")} sats</button>
            <button className="ghost" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "transfer_pqm", userId: walletForm.userId, toUserId: walletForm.toUserId, amount: Number(walletForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "transferTo")} PQM</button>
            <label>{t(lang, "destination")}<input className="field" value={walletForm.destination} onChange={(e) => setWalletForm({ ...walletForm, destination: e.target.value })} /></label>
            <label>{t(lang, "amount")}<input className="field" value={walletForm.chainAmount} onChange={(e) => setWalletForm({ ...walletForm, chainAmount: e.target.value })} /></label>
            <button className="danger" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "sweep_solana", userId: walletForm.userId, destination: walletForm.destination, chainAmount: walletForm.chainAmount }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "sweepWallet")} Solana</button>
          </div>
          <h3>{t(lang, "auditLog")}</h3>
          {audit.map((row, index) => <span key={index} className="small muted">{String(row.action)} · {String(row.target ?? "")} · {String(row.detail ?? "")}</span>)}
        </>
      )}

      {section === "token" && (
        <div className="stack">
          <p>{t(lang, "treasury")}: {String(token?.treasury ?? 0)} PQM</p>
          <label>{t(lang, "amount")}<input className="field" value={tokenForm.amount} onChange={(e) => setTokenForm({ ...tokenForm, amount: e.target.value })} /></label>
          <label>{t(lang, "usersAdmin")}<input className="field" value={tokenForm.userId} onChange={(e) => setTokenForm({ ...tokenForm, userId: e.target.value })} /></label>
          <button className="primary" onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "mint", amount: Number(tokenForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "mintPqm")}</button>
          <button className="ghost" onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "burn", amount: Number(tokenForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "burnPqm")}</button>
          <button className="ghost" onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "grant", userId: tokenForm.userId, amount: Number(tokenForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "grantPqm")}</button>
          <label>{t(lang, "transferTo")}<input className="field" value={tokenForm.toUserId} onChange={(e) => setTokenForm({ ...tokenForm, toUserId: e.target.value })} placeholder="pqm_treasury" /></label>
          <button className="ghost" onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "transfer", fromUserId: tokenForm.userId || "pqm_treasury", toUserId: tokenForm.toUserId, amount: Number(tokenForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "transferTo")} PQM</button>
          <p className="status">{t(lang, "pqmComingSoon")}</p>
          <label>{t(lang, "solanaMint")}<input className="field" value={tokenForm.spl} onChange={(e) => setTokenForm({ ...tokenForm, spl: e.target.value })} /></label>
          <label>{t(lang, "holderMinimum")}<input className="field" value={tokenForm.founderMin} onChange={(e) => setTokenForm({ ...tokenForm, founderMin: e.target.value })} /></label>
          <label>{t(lang, "tierCouncil")}<input className="field" value={tokenForm.councilMin} onChange={(e) => setTokenForm({ ...tokenForm, councilMin: e.target.value })} /></label>
          <label>{t(lang, "tierSovereign")}<input className="field" value={tokenForm.sovereignMin} onChange={(e) => setTokenForm({ ...tokenForm, sovereignMin: e.target.value })} /></label>
          <label>{t(lang, "platformFee")}<input className="field" value={tokenForm.founderFeePercent} onChange={(e) => setTokenForm({ ...tokenForm, founderFeePercent: e.target.value })} /></label>
          <button className="primary" onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "settings", solanaMint: tokenForm.spl, founderFeePercent: Number(tokenForm.founderFeePercent), tiers: [{ id: "standard", min: 0 }, { id: "founder", min: Number(tokenForm.founderMin) }, { id: "council", min: Number(tokenForm.councilMin) }, { id: "sovereign", min: Number(tokenForm.sovereignMin) }] }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "saveTiers")}</button>
          {Array.isArray(token?.ledger) && (token?.ledger as Array<Record<string, unknown>>).map((row, index) => (
            <span key={index} className="small muted">{String(row.kind)} · {String(row.userId)} · {String(row.delta)}</span>
          ))}
        </div>
      )}

      {section === "fees" && (
        <div className="stack">
          <p>{String(fees?.feeAddress ?? "")} · {String(fees?.feePercent ?? 10)}%</p>
          <p className="small">{t(lang, "mintManual")}</p>
          <p className="small mono">{t(lang, "mintKeyset")}: {String(mint.keysetId ?? "")}</p>
          <h3>{t(lang, "pendingMint")}</h3>
          {Array.isArray(fees?.mintQuotes) && (fees?.mintQuotes as Array<Record<string, unknown>>).map((quote) => (
            <div key={String(quote.id)} className="card pad stack">
              <span className="mono">{String(quote.id)}</span>
              <span>{String(quote.amountSats)} sats{quote.fiat ? ` · ${formatFiat(quote.fiat as FiatQuote)}` : ""}</span>
              <span className="small">{String(quote.paymentNote ?? "")}</span>
              <button className="primary" onClick={() => api("/api/admin/fees", { method: "POST", body: JSON.stringify({ action: "confirm_mint", quoteId: quote.id }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "confirmMint")}</button>
            </div>
          ))}
          {Array.isArray(fees?.fees) && (fees?.fees as Array<Record<string, unknown>>).map((fee) => (
            <div key={String(fee.id)} className="meta"><span>{String(fee.orderId)}</span><span>{String(fee.amountSats)} sats{fee.fiat ? ` · ${formatFiat(fee.fiat as FiatQuote)}` : ""} · {String(fee.status)}</span></div>
          ))}
        </div>
      )}

      {section === "bot" && (
        <div className="card pad stack">
          <p className="small">{t(lang, "botToken")}: {bot?.botConfigured ? t(lang, "configured") : t(lang, "missing")}</p>
          <p className="small">{t(lang, "webhookSecret")}: {bot?.webhookSecretConfigured ? t(lang, "configured") : t(lang, "missing")}</p>
          <p className="small mono">{t(lang, "webhook")}: {String((bot?.webhook as { url?: string } | null)?.url || t(lang, "notRegistered"))}</p>
          <button className="ghost" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "webhook", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "setupWebhook")}</button>
          <button className="ghost" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "menu", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "setupMenu")}</button>
          <button className="primary" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "pin-launcher", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "pinMarketplace")}</button>
          <button className="ghost" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "test-post", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "testPost")}</button>
          <label>{t(lang, "announcement")}<textarea value={announcement} onChange={(e) => setAnnouncement(e.target.value)} /></label>
          <button className="primary" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "announce", text: announcement, appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "sendAnnouncement")}</button>
        </div>
      )}

      <button className="ghost" onClick={() => api("/api/admin/login", { method: "POST", body: JSON.stringify({ action: "sign_out" }) }).then(() => window.location.reload())}>{t(lang, "adminSignOut")}</button>
    </section>
  );
}
