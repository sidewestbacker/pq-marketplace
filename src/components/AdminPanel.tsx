"use client";

import { useEffect, useMemo, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { formatFiat, type FiatQuote } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type PermissionKey = "manage_escrow" | "manage_listings" | "manage_communities" | "view_wallets" | "manage_wallets" | "manage_pqm" | "manage_permissions";
type StaffView = { role: string; superAdmin: boolean; permissions: Record<PermissionKey, boolean> };
type AdminSection = "overview" | "escrow" | "listings" | "communities" | "users" | "permissions" | "wallets" | "token" | "fees" | "bot";
type EscrowItem = Record<string, unknown> & { orderId?: string; state?: string; timeline?: Array<Record<string, unknown>> };
type PermissionUser = {
  id: string;
  displayName: string;
  username: string | null;
  telegramId: string | null;
  role: string;
  superAdmin: boolean;
  permissions: Record<PermissionKey, boolean>;
};

const PERMISSION_KEYS: PermissionKey[] = ["manage_escrow", "manage_listings", "manage_communities", "view_wallets", "manage_wallets", "manage_pqm", "manage_permissions"];
const ESCROW_STATES = ["awaiting_funding", "payment_submitted", "funded_locked", "delivered", "disputed", "released", "refunded", "cancelled"];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "request_failed");
  return data;
}

function methodLabel(method: unknown) {
  if (method === "bey" || method === "lightning" || method === "manual") return "Bey Wallet";
  if (method === "cashu") return "Cashu";
  if (method === "solana") return "Solana";
  return method ? String(method) : "—";
}

function stateVariant(state: string): "default" | "success" | "warning" | "danger" | "outline" {
  if (state === "released") return "success";
  if (state === "disputed" || state === "refunded" || state === "cancelled") return "danger";
  if (state === "funded_locked" || state === "delivered") return "warning";
  return "default";
}

export function AdminPanel({ lang, staff, onNotice, onError }: { lang: Lang; staff: StaffView | null; onNotice: (value: string) => void; onError: (value: string) => void }) {
  const can = (key: PermissionKey) => Boolean(staff?.superAdmin || staff?.permissions?.[key]);
  const sections = useMemo(() => {
    const items: Array<[AdminSection, Parameters<typeof t>[1]]> = [["overview", "overview"]];
    if (can("manage_escrow")) items.push(["escrow", "escrowAdmin"]);
    if (can("manage_listings")) items.push(["listings", "listingsMod"]);
    if (can("manage_communities")) items.push(["communities", "communitiesAdmin"]);
    if (staff?.superAdmin) items.push(["users", "usersAdmin"]);
    if (can("manage_permissions")) items.push(["permissions", "permissionsAdmin"]);
    if (can("view_wallets")) items.push(["wallets", "walletsAdmin"]);
    if (can("manage_pqm")) items.push(["token", "tokenAdmin"]);
    if (staff?.superAdmin) items.push(["fees", "feesMint"], ["bot", "botGroup"]);
    return items;
  }, [staff]);

  const [section, setSection] = useState<AdminSection>("overview");
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [escrows, setEscrows] = useState<EscrowItem[]>([]);
  const [escrowState, setEscrowState] = useState("all");
  const [escrowQuery, setEscrowQuery] = useState("");
  const [selected, setSelected] = useState<EscrowItem | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState("");
  const [confirmReceiptChecked, setConfirmReceiptChecked] = useState(false);
  const [listings, setListings] = useState<Array<Record<string, unknown>>>([]);
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [locations, setLocations] = useState<Array<{ id: string; region: string; city: string }>>([]);
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [permissionUsers, setPermissionUsers] = useState<PermissionUser[]>([]);
  const [editingAccess, setEditingAccess] = useState<PermissionUser | null>(null);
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
  const [tokenForm, setTokenForm] = useState({ amount: "100000", userId: "", toUserId: "", spl: "", founderFeePercent: "5", founderMin: "100000", councilMin: "500000", sovereignMin: "1000000" });
  const [adminSolana, setAdminSolana] = useState("");
  const [escrowConsole, setEscrowConsole] = useState<Record<string, unknown> | null>(null);
  const [customSplit, setCustomSplit] = useState({ sellerLamports: "", feeLamports: "", devLamports: "", refundLamports: "" });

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

  async function loadEscrows() {
    const params = new URLSearchParams();
    if (escrowState !== "all") params.set("state", escrowState);
    if (escrowQuery.trim()) params.set("q", escrowQuery.trim());
    const data = await api<{ escrows: EscrowItem[]; console?: Record<string, unknown> }>(`/api/admin/escrows?${params.toString()}`);
    setEscrows(data.escrows);
    setEscrowConsole(data.console ?? null);
    if (selected?.orderId) setSelected(data.escrows.find((item) => item.orderId === selected.orderId) ?? null);
  }

  async function refresh() {
    if (section === "overview") {
      setOverview(await api("/api/admin/overview"));
      if (can("view_wallets")) {
        await loadWallets(false);
        refreshLiveWallets().catch((err: Error) => onError(err.message));
      }
    }
    if (section === "escrow") await loadEscrows();
    if (section === "listings") setListings((await api<{ listings: Array<Record<string, unknown>> }>(`/api/admin/listings?q=${encodeURIComponent(query)}`)).listings);
    if (section === "communities") {
      const data = await api<{ groups: Array<Record<string, unknown>>; locations: Array<{ id: string; region: string; city: string }> }>("/api/admin/communities");
      setGroups(data.groups);
      setLocations(data.locations);
    }
    if (section === "users") setUsers((await api<{ users: Array<Record<string, unknown>> }>(`/api/admin/users?q=${encodeURIComponent(query)}`)).users);
    if (section === "permissions") setPermissionUsers((await api<{ users: PermissionUser[] }>(`/api/admin/permissions?q=${encodeURIComponent(query)}`)).users);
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
    if (section === "fees") {
      const data = await api<Record<string, unknown>>("/api/admin/fees");
      setFees(data);
      const vault = (data.vault ?? {}) as Record<string, unknown>;
      setAdminSolana(String(vault.adminSolanaAddress ?? ""));
    }
    if (section === "bot") setBot(await api("/api/bot/status"));
  }

  useEffect(() => {
    if (!sections.some(([id]) => id === section)) setSection(sections[0]?.[0] ?? "overview");
  }, [sections, section]);

  useEffect(() => {
    refresh().catch((err: Error) => onError(err.message));
  }, [section, escrowState]);

  const stats = (overview?.stats ?? {}) as Record<string, number>;
  const mint = ((section === "fees" ? fees?.mint : overview?.mint) ?? {}) as Record<string, unknown>;

  function accountLabel(wallet: Record<string, unknown>) {
    const username = wallet.username ? `@${String(wallet.username)}` : "";
    const telegramId = wallet.telegramId ? String(wallet.telegramId) : "";
    return [username, telegramId].filter(Boolean).join(" · ") || String(wallet.id);
  }

  function permissionLabel(key: PermissionKey) {
    if (key === "manage_escrow") return t(lang, "permManageEscrow");
    if (key === "manage_listings") return t(lang, "permManageListings");
    if (key === "manage_communities") return t(lang, "permManageCommunities");
    if (key === "view_wallets") return t(lang, "permViewWallets");
    if (key === "manage_wallets") return t(lang, "permManageWallets");
    if (key === "manage_pqm") return t(lang, "permManagePqm");
    return t(lang, "permManagePermissions");
  }

  async function runEscrowAction() {
    if (!selected?.orderId || !pendingAction) return;
    await api("/api/admin/escrows", {
      method: "POST",
      body: JSON.stringify({
        orderId: selected.orderId,
        action: pendingAction,
        note: actionNote,
        ...(pendingAction === "confirm_funding" ? { confirmedReceiptInWallet: confirmReceiptChecked } : {}),
      }),
    });
    setPendingAction(null);
    setActionNote("");
    setConfirmReceiptChecked(false);
    await loadEscrows();
    onNotice(t(lang, "confirmAction"));
  }

  const walletsBoard = (
    <div className="stack">
      <h3>{t(lang, "allWallets")}</h3>
      <p className="small muted">{t(lang, "allWalletsHint")}</p>
      <div className="wallet-totals">
        <Card><CardHeader><CardTitle className="text-sm text-[#8aa3a0]">{t(lang, "allWallets")}</CardTitle><strong>{walletTotals.wallets}</strong></CardHeader></Card>
        <Card><CardHeader><CardTitle className="text-sm text-[#8aa3a0]">{t(lang, "solLive")}</CardTitle><strong>{walletTotals.sol.toFixed(6)}</strong></CardHeader></Card>
        <Card><CardHeader><CardTitle className="text-sm text-[#8aa3a0]">{t(lang, "pqmBalance")}</CardTitle><strong>{walletTotals.pqm} PQM</strong></CardHeader></Card>
        <Card><CardHeader><CardTitle className="text-sm text-[#8aa3a0]">{t(lang, "satsBalance")}</CardTitle><strong>{walletTotals.sats} sats</strong>{walletTotals.satsFiat ? <span className="small muted">{formatFiat(walletTotals.satsFiat)}</span> : null}</CardHeader></Card>
      </div>
      <Button onClick={() => refreshLiveWallets().catch((err: Error) => onError(err.message))}>{t(lang, "refreshBalances")}</Button>
      {walletsRefreshing && <p className="small muted">{t(lang, "refreshBalances")}…</p>}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t(lang, "walletName")}</TableHead>
            <TableHead>Solana</TableHead>
            <TableHead>{t(lang, "beyWallet")}</TableHead>
            <TableHead>{t(lang, "lightningPay")}</TableHead>
            <TableHead>{t(lang, "solLive")}</TableHead>
            <TableHead>PQM</TableHead>
            <TableHead>sats</TableHead>
            <TableHead>{t(lang, "statusBadge")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {wallets.map((wallet) => (
            <TableRow key={String(wallet.id)}>
              <TableCell data-label={t(lang, "walletName")}>
                <strong>{String(wallet.displayName)}</strong>
                <div className="small muted">{accountLabel(wallet)}</div>
              </TableCell>
              <TableCell data-label="Solana">
                <div className="wallet-copy">
                  <span className="mono">{String(wallet.solanaAddress ?? "—")}</span>
                  {wallet.solanaAddress ? <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(String(wallet.solanaAddress)).then(() => onNotice(t(lang, "copied"))).catch((err: Error) => onError(err.message))}>{t(lang, "copyAddress")}</Button> : null}
                </div>
              </TableCell>
              <TableCell data-label={t(lang, "beyWallet")}>{wallet.beyWallet ? <span>{String(wallet.beyWallet)}</span> : t(lang, "noBeyWallet")}</TableCell>
              <TableCell data-label={t(lang, "lightningPay")}>{wallet.lightningPay ? <span className="mono">{String(wallet.lightningPay)}</span> : t(lang, "noBeyWallet")}</TableCell>
              <TableCell data-label={t(lang, "solLive")}>{String(wallet.solBalance || "—")}</TableCell>
              <TableCell data-label="PQM">{String(wallet.pqmBalance ?? 0)}</TableCell>
              <TableCell data-label="sats">{String(wallet.satsBalance ?? 0)}</TableCell>
              <TableCell data-label={t(lang, "statusBadge")}>
                <div className="stack">
                  <Badge variant={wallet.frozen ? "danger" : "success"}>{wallet.frozen ? t(lang, "walletFrozen") : t(lang, "walletActive")}</Badge>
                  {can("manage_wallets") && (
                    <Button variant="outline" size="sm" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: wallet.frozen ? "unfreeze" : "freeze", userId: wallet.id }) }).then(refresh).catch((err: Error) => onError(err.message))}>{wallet.frozen ? t(lang, "unfreezeWallet") : t(lang, "freezeWallet")}</Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <section className="stack panel admin-panel">
      <h2>{t(lang, "adminPanel")}</h2>
      <Tabs value={section} onValueChange={(value) => setSection(value as AdminSection)}>
        <TabsList>
          {sections.map(([id, key]) => <TabsTrigger key={id} value={id}>{t(lang, key)}</TabsTrigger>)}
        </TabsList>
      </Tabs>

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
              <Card key={String(key)}><CardHeader><span className="small muted">{t(lang, key as Parameters<typeof t>[1])}</span><strong>{String(value ?? 0)}</strong></CardHeader></Card>
            ))}
          </div>
          <p className="small muted">{String(overview?.feeAddress ?? "sidewestbacker@bey.cash")}</p>
          {can("view_wallets") ? walletsBoard : null}
        </div>
      )}

      {section === "escrow" && (
        <div className="stack">
          <Card>
            <CardHeader>
              <CardTitle>{t(lang, "escrowConsole")}</CardTitle>
              <Badge variant={escrowConsole?.status === "LIVE" ? "success" : "warning"}>{String(escrowConsole?.status ?? t(lang, "escrowAwaitingKey"))}</Badge>
            </CardHeader>
            <CardContent className="stack">
              <p className="small">{t(lang, "escrowKeyStatus")}: {String(escrowConsole?.status ?? "AWAITING_KEY")}</p>
              <p className="small">{t(lang, "escrowPublicAddress")}</p>
              <p className="mono">{String(escrowConsole?.address ?? "—")}</p>
              <div className="flex flex-wrap gap-2">
                {escrowConsole?.address ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(String(escrowConsole.address)).then(() => onNotice(t(lang, "copied")))}>{t(lang, "copyAddress")}</Button>
                    <a className="group-badge" href={`https://solscan.io/account/${String(escrowConsole.address)}`} target="_blank" rel="noreferrer">{t(lang, "solscanLink")}</a>
                  </>
                ) : null}
                <Button variant="outline" size="sm" onClick={() => loadEscrows().catch((err: Error) => onError(err.message))}>{t(lang, "refreshBalance")}</Button>
              </div>
              <p className="small">{t(lang, "escrowLiveBalance")}: {String(escrowConsole?.balanceSol ?? "—")} SOL{escrowConsole?.balanceFiat ? ` · ${formatFiat(escrowConsole.balanceFiat as FiatQuote)}` : ""}</p>
              <p className="small">{t(lang, "feeWallet")}: <span className="mono">{String(escrowConsole?.feeWallet ?? "—")}</span></p>
              <p className="small">{t(lang, "devFundWallet")}: <span className="mono">{String(escrowConsole?.devWallet ?? "—")}</span></p>
            </CardContent>
          </Card>
          <div className="row">
            <Input value={escrowQuery} onChange={(e) => setEscrowQuery(e.target.value)} placeholder={t(lang, "search")} />
            <Button variant="outline" onClick={() => loadEscrows().catch((err: Error) => onError(err.message))}>{t(lang, "search")}</Button>
          </div>
          <Tabs value={escrowState} onValueChange={setEscrowState}>
            <TabsList>
              <TabsTrigger value="all">{t(lang, "allStatuses")}</TabsTrigger>
              {ESCROW_STATES.map((state) => <TabsTrigger key={state} value={state}>{state}</TabsTrigger>)}
            </TabsList>
          </Tabs>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{t(lang, "sell")}</TableHead>
                <TableHead>{t(lang, "city")}</TableHead>
                <TableHead>{t(lang, "paymentMethod")}</TableHead>
                <TableHead>sats</TableHead>
                <TableHead>{t(lang, "statusBadge")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {escrows.map((escrow) => (
                <TableRow key={String(escrow.orderId)} className="cursor-pointer" onClick={() => setSelected(escrow)}>
                  <TableCell data-label="ID"><span className="mono">{String(escrow.orderId)}</span></TableCell>
                  <TableCell data-label={t(lang, "sell")}>{String(escrow.title)}<div className="small muted">{String(escrow.buyer)} → {String(escrow.seller)}</div></TableCell>
                  <TableCell data-label={t(lang, "city")}>{String(escrow.city ?? "—")}</TableCell>
                  <TableCell data-label={t(lang, "paymentMethod")}>{methodLabel(escrow.fundingMethod)}</TableCell>
                  <TableCell data-label="sats">{String(escrow.priceSats)}{escrow.fiat ? <div className="small muted">{formatFiat(escrow.fiat as FiatQuote)}</div> : null}</TableCell>
                  <TableCell data-label={t(lang, "statusBadge")}><Badge variant={stateVariant(String(escrow.state))}>{String(escrow.state)}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {section === "listings" && (
        <>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, "search")} />
          <Button variant="outline" onClick={() => refresh().catch((err: Error) => onError(err.message))}>{t(lang, "search")}</Button>
          {listings.map((listing) => (
            <Card key={String(listing.id)}><CardContent className="stack pad">
              <strong>{String(listing.titlePl)}</strong>
              <span className="small">{String(listing.city ?? "")}{listing.city && listing.region ? ", " : ""}{String(listing.region ?? "")}</span>
              <span className="small muted">{String(listing.status)} · {String(listing.priceSats)} sats</span>
              <div className="row">
                <Button variant="outline" onClick={() => api("/api/admin/listings", { method: "PATCH", body: JSON.stringify({ id: listing.id, featured: !listing.featured }) }).then(refresh)}>{listing.featured ? t(lang, "unfeature") : t(lang, "feature")}</Button>
                <Button variant="outline" onClick={() => api("/api/admin/listings", { method: "PATCH", body: JSON.stringify({ id: listing.id, status: listing.status === "paused" ? "active" : "paused" }) }).then(refresh)}>{listing.status === "paused" ? t(lang, "resume") : t(lang, "pause")}</Button>
              </div>
              <Button variant="destructive" onClick={() => api("/api/admin/listings", { method: "PATCH", body: JSON.stringify({ id: listing.id, delete: true }) }).then(refresh)}>{t(lang, "remove")}</Button>
            </CardContent></Card>
          ))}
        </>
      )}

      {section === "communities" && (
        <>
          {groups.map((group) => (
            <Card key={String(group.id)}><CardContent className="stack pad">
              <strong>{String(group.name)}</strong>
              <span className="small">{String(group.city)}, {String(group.region)}</span>
              <div className="row">
                <Button variant="outline" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "group", id: group.id, verified: !group.verified }) }).then(refresh)}>{group.verified ? t(lang, "unverify") : t(lang, "verify")}</Button>
                <Button variant="destructive" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "group", id: group.id, delete: true }) }).then(refresh)}>{t(lang, "remove")}</Button>
              </div>
            </CardContent></Card>
          ))}
          {locations.map((place) => (
            <Card key={place.id}><CardContent className="stack pad">
              <span>{place.city}, {place.region}</span>
              <Input value={mergeId} onChange={(e) => setMergeId(e.target.value)} placeholder={t(lang, "merge")} />
              <div className="row">
                <Button variant="outline" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "location", id: place.id, mergeId }) }).then(refresh)}>{t(lang, "merge")}</Button>
                <Button variant="destructive" onClick={() => api("/api/admin/communities", { method: "PATCH", body: JSON.stringify({ kind: "location", id: place.id, delete: true }) }).then(refresh)}>{t(lang, "remove")}</Button>
              </div>
            </CardContent></Card>
          ))}
        </>
      )}

      {section === "users" && (
        <>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, "search")} />
          <Button variant="outline" onClick={() => refresh().catch((err: Error) => onError(err.message))}>{t(lang, "search")}</Button>
          {users.map((user) => (
            <Card key={String(user.id)}><CardContent className="stack pad">
              <strong>{String(user.displayName)}</strong>
              <span className="mono">Solana {String(user.solanaAddress ?? "—")}</span>
              <div className="row">
                <Button variant="outline" onClick={() => api("/api/admin/users", { method: "PATCH", body: JSON.stringify({ id: user.id, verified: !user.verified }) }).then(refresh)}>{user.verified ? t(lang, "unverify") : t(lang, "verify")}</Button>
                <Button variant="destructive" onClick={() => api("/api/admin/users", { method: "PATCH", body: JSON.stringify({ id: user.id, banned: !user.banned }) }).then(refresh)}>{user.banned ? t(lang, "unban") : t(lang, "ban")}</Button>
              </div>
            </CardContent></Card>
          ))}
        </>
      )}

      {section === "permissions" && (
        <div className="stack">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, "search")} />
          <Button variant="outline" onClick={() => refresh().catch((err: Error) => onError(err.message))}>{t(lang, "search")}</Button>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(lang, "walletName")}</TableHead>
                <TableHead>{t(lang, "roleLabel")}</TableHead>
                <TableHead>{t(lang, "permissionsAdmin")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {permissionUsers.map((user) => (
                <TableRow key={user.id} className="cursor-pointer" onClick={() => setEditingAccess({ ...user, permissions: { ...user.permissions } })}>
                  <TableCell data-label={t(lang, "walletName")}><strong>{user.displayName}</strong><div className="small muted">{user.username ? `@${user.username}` : user.id}</div></TableCell>
                  <TableCell data-label={t(lang, "roleLabel")}><Badge variant={user.superAdmin ? "success" : "outline"}>{user.superAdmin ? t(lang, "roleSuperAdmin") : user.role}</Badge></TableCell>
                  <TableCell data-label={t(lang, "permissionsAdmin")}>{PERMISSION_KEYS.filter((key) => user.permissions[key]).map((key) => permissionLabel(key)).join(", ") || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {section === "wallets" && (
        <>
          {walletsBoard}
          {can("manage_wallets") && (
            <Card><CardContent className="stack pad">
              <Label>{t(lang, "walletName")}
                <select className="field" value={walletForm.userId} onChange={(e) => setWalletForm({ ...walletForm, userId: e.target.value })}>
                  <option value="">{t(lang, "walletName")}</option>
                  {wallets.map((wallet) => <option key={String(wallet.id)} value={String(wallet.id)}>{String(wallet.displayName)}</option>)}
                </select>
              </Label>
              <Label>{t(lang, "amount")}<Input value={walletForm.amount} onChange={(e) => setWalletForm({ ...walletForm, amount: e.target.value })} /></Label>
              <Label>{t(lang, "transferTo")}<Input value={walletForm.toUserId} onChange={(e) => setWalletForm({ ...walletForm, toUserId: e.target.value })} placeholder="pqm_treasury" /></Label>
              <div className="row">
                <Button variant="outline" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "adjust_sats", userId: walletForm.userId, amount: Number(walletForm.amount), direction: "credit" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "credit")} sats</Button>
                <Button variant="outline" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "adjust_pqm", userId: walletForm.userId, amount: Number(walletForm.amount), direction: "credit" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "credit")} PQM</Button>
              </div>
              <Button variant="outline" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "transfer_sats", userId: walletForm.userId, toUserId: walletForm.toUserId, amount: Number(walletForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "transferTo")} sats</Button>
              <Label>{t(lang, "destination")}<Input value={walletForm.destination} onChange={(e) => setWalletForm({ ...walletForm, destination: e.target.value })} /></Label>
              <Label>{t(lang, "amount")}<Input value={walletForm.chainAmount} onChange={(e) => setWalletForm({ ...walletForm, chainAmount: e.target.value })} /></Label>
              <Button variant="destructive" onClick={() => api("/api/admin/wallets", { method: "POST", body: JSON.stringify({ action: "sweep_solana", userId: walletForm.userId, destination: walletForm.destination, chainAmount: walletForm.chainAmount }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "sweepWallet")} Solana</Button>
            </CardContent></Card>
          )}
          <h3>{t(lang, "auditLog")}</h3>
          {audit.map((row, index) => <span key={index} className="small muted">{String(row.action)} · {String(row.target ?? "")} · {String(row.detail ?? "")}</span>)}
        </>
      )}

      {section === "token" && (
        <div className="stack">
          <p>{t(lang, "treasury")}: {String(token?.treasury ?? 0)} PQM</p>
          <Label>{t(lang, "amount")}<Input value={tokenForm.amount} onChange={(e) => setTokenForm({ ...tokenForm, amount: e.target.value })} /></Label>
          <Label>{t(lang, "usersAdmin")}<Input value={tokenForm.userId} onChange={(e) => setTokenForm({ ...tokenForm, userId: e.target.value })} /></Label>
          <Button onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "mint", amount: Number(tokenForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "mintPqm")}</Button>
          <Button variant="outline" onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "grant", userId: tokenForm.userId, amount: Number(tokenForm.amount) }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "grantPqm")}</Button>
          <p className="status">{t(lang, "pqmComingSoon")}</p>
          <Label>{t(lang, "solanaMint")}<Input value={tokenForm.spl} onChange={(e) => setTokenForm({ ...tokenForm, spl: e.target.value })} /></Label>
          <Button onClick={() => api("/api/admin/token", { method: "POST", body: JSON.stringify({ action: "settings", solanaMint: tokenForm.spl, founderFeePercent: Number(tokenForm.founderFeePercent), tiers: [{ id: "standard", min: 0 }, { id: "founder", min: Number(tokenForm.founderMin) }, { id: "council", min: Number(tokenForm.councilMin) }, { id: "sovereign", min: Number(tokenForm.sovereignMin) }] }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "saveTiers")}</Button>
        </div>
      )}

      {section === "fees" && (
        <div className="stack">
          <Card>
            <CardHeader><CardTitle>{t(lang, "feeVault")}</CardTitle></CardHeader>
            <CardContent className="stack">
              <p className="small muted">{t(lang, "feeVaultHint")}</p>
              <div className="kpi-grid">
                <Card><CardHeader><span className="small muted">{t(lang, "platformFee")}</span><strong>{String(((fees?.vault ?? {}) as Record<string, unknown>).feeTotalSats ?? 0)} sats</strong>{((fees?.vault ?? {}) as Record<string, unknown>).feeFiat ? <span className="small muted">{formatFiat(((fees?.vault ?? {}) as Record<string, unknown>).feeFiat as FiatQuote)}</span> : null}{((fees?.vault ?? {}) as Record<string, unknown>).feeSol ? <span className="small muted">{String(((fees?.vault ?? {}) as Record<string, unknown>).feeSol)} SOL</span> : null}</CardHeader></Card>
                <Card><CardHeader><span className="small muted">{t(lang, "devFund")}</span><strong>{String(((fees?.vault ?? {}) as Record<string, unknown>).devTotalSats ?? 0)} sats</strong>{((fees?.vault ?? {}) as Record<string, unknown>).devFiat ? <span className="small muted">{formatFiat(((fees?.vault ?? {}) as Record<string, unknown>).devFiat as FiatQuote)}</span> : null}{((fees?.vault ?? {}) as Record<string, unknown>).devSol ? <span className="small muted">{String(((fees?.vault ?? {}) as Record<string, unknown>).devSol)} SOL</span> : null}</CardHeader></Card>
                <Card><CardHeader><span className="small muted">{t(lang, "ownerTotal")}</span><strong>{String(((fees?.vault ?? {}) as Record<string, unknown>).ownerTotalSats ?? 0)} sats</strong>{((fees?.vault ?? {}) as Record<string, unknown>).ownerFiat ? <span className="small muted">{formatFiat(((fees?.vault ?? {}) as Record<string, unknown>).ownerFiat as FiatQuote)}</span> : null}{((fees?.vault ?? {}) as Record<string, unknown>).ownerSol ? <span className="small muted">{String(((fees?.vault ?? {}) as Record<string, unknown>).ownerSol)} SOL</span> : null}</CardHeader></Card>
                <Card><CardHeader><span className="small muted">Cashu</span><strong>{String(((fees?.vault ?? {}) as Record<string, unknown>).cashuVaultSats ?? 0)} sats</strong></CardHeader></Card>
              </div>
              <p className="small">{String(fees?.feeAddress ?? "sidewestbacker@bey.cash")} · {String(fees?.feePercent ?? 10)}% + {String(fees?.devPercent ?? 2)}%</p>
              <Label>{t(lang, "adminSolanaAddress")}<Input value={adminSolana} onChange={(e) => setAdminSolana(e.target.value)} /></Label>
              <div className="row">
                <Button onClick={() => api("/api/admin/fees", { method: "POST", body: JSON.stringify({ action: "set_admin_solana", address: adminSolana }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "saveAdminSolana")}</Button>
                <Button variant="outline" onClick={() => api("/api/admin/fees", { method: "POST", body: JSON.stringify({ action: "claim_cashu_fees" }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "claimCashuFees")}</Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>{t(lang, "feeRail")}</TableHead>
                    <TableHead>{t(lang, "feeKind")}</TableHead>
                    <TableHead>sats</TableHead>
                    <TableHead>{t(lang, "feeDestination")}</TableHead>
                    <TableHead>{t(lang, "paymentProof")}</TableHead>
                    <TableHead>{t(lang, "statusBadge")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(Array.isArray(fees?.fees) ? fees.fees as Array<Record<string, unknown>> : []).map((fee) => (
                    <TableRow key={String(fee.id)}>
                      <TableCell data-label="ID"><span className="mono">{String(fee.orderId)}</span></TableCell>
                      <TableCell data-label={t(lang, "feeRail")}>{String(fee.rail ?? "bey")}</TableCell>
                      <TableCell data-label={t(lang, "feeKind")}>{fee.kind === "dev_fund" ? t(lang, "devFund") : t(lang, "platformFee")}</TableCell>
                      <TableCell data-label="sats">{String(fee.amountSats)}{fee.fiat ? <div className="small muted">{formatFiat(fee.fiat as FiatQuote)}</div> : null}{fee.solAmount ? <div className="small muted">{String(fee.solAmount)} SOL</div> : null}</TableCell>
                      <TableCell data-label={t(lang, "feeDestination")}><span className="mono">{String(fee.destination ?? fee.address ?? "")}</span></TableCell>
                      <TableCell data-label={t(lang, "paymentProof")}><span className="mono">{String(fee.proof ?? "—")}</span></TableCell>
                      <TableCell data-label={t(lang, "statusBadge")}><Badge variant={fee.status === "auto_settled" ? "success" : "outline"}>{String(fee.status)}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <p className="small mono">{t(lang, "mintKeyset")}: {String(mint.keysetId ?? "")}</p>
          {Array.isArray(fees?.mintQuotes) && (fees?.mintQuotes as Array<Record<string, unknown>>).map((quote) => (
            <Card key={String(quote.id)}><CardContent className="stack pad">
              <span className="mono">{String(quote.id)}</span>
              <span>{String(quote.amountSats)} sats</span>
              <Button onClick={() => api("/api/admin/fees", { method: "POST", body: JSON.stringify({ action: "confirm_mint", quoteId: quote.id }) }).then(refresh).catch((err: Error) => onError(err.message))}>{t(lang, "confirmMint")}</Button>
            </CardContent></Card>
          ))}
        </div>
      )}

      {section === "bot" && (
        <Card><CardContent className="stack pad">
          <p className="small">{t(lang, "botToken")}: {bot?.botConfigured ? t(lang, "configured") : t(lang, "missing")}</p>
          <Button variant="outline" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "webhook", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "setupWebhook")}</Button>
          <Button variant="outline" onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "menu", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "setupMenu")}</Button>
          <Button onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "pin-launcher", appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "pinMarketplace")}</Button>
          <Label>{t(lang, "announcement")}<Textarea value={announcement} onChange={(e) => setAnnouncement(e.target.value)} /></Label>
          <Button onClick={() => api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action: "announce", text: announcement, appUrl: window.location.origin }) }).then(() => onNotice(t(lang, "setupDone"))).catch((err: Error) => onError(err.message))}>{t(lang, "sendAnnouncement")}</Button>
        </CardContent></Card>
      )}

      <Button variant="outline" onClick={() => api("/api/admin/login", { method: "POST", body: JSON.stringify({ action: "sign_out" }) }).then(() => window.location.reload())}>{t(lang, "adminSignOut")}</Button>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent closeLabel={t(lang, "close")}>
          <DialogHeader>
            <DialogTitle>{String(selected?.orderId ?? "")}</DialogTitle>
            <DialogDescription>{String(selected?.title ?? "")} · {String(selected?.city ?? "")}</DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="stack">
              <Badge variant={stateVariant(String(selected.state))}>{String(selected.state)}</Badge>
              <p className="small">{String(selected.buyer)} → {String(selected.seller)}</p>
              <p className="small">{t(lang, "paymentMethod")}: {methodLabel(selected.fundingMethod)}</p>
              <p className="small">{String(selected.priceSats)} sats{selected.fiat ? ` · ${formatFiat(selected.fiat as FiatQuote)}` : ""}</p>
              <p className="small">{t(lang, "sellerShare")}: {String(selected.sellerSats)} sats{selected.sellerFiat ? ` · ${formatFiat(selected.sellerFiat as FiatQuote)}` : ""}{selected.sellerSol ? ` · ${String(selected.sellerSol)} SOL` : ""}</p>
              <p className="small">{t(lang, "platformFee")}: {String(selected.feeSats)} sats{selected.feeFiat ? ` · ${formatFiat(selected.feeFiat as FiatQuote)}` : ""}{selected.feeSol ? ` · ${String(selected.feeSol)} SOL` : ""} → {selected.fundingMethod === "solana" ? String(escrowConsole?.feeWallet ?? selected.feeAddress ?? "—") : String(selected.feeAddress ?? "sidewestbacker@bey.cash")}</p>
              <p className="small">{t(lang, "devFund")}: {String(selected.devSats ?? 0)} sats{selected.devFiat ? ` · ${formatFiat(selected.devFiat as FiatQuote)}` : ""}{selected.devSol ? ` · ${String(selected.devSol)} SOL` : ""} → {selected.fundingMethod === "solana" ? String(escrowConsole?.devWallet ?? escrowConsole?.feeWallet ?? "—") : String(selected.feeAddress ?? "sidewestbacker@bey.cash")}</p>
              <p className="small">{t(lang, "ownerTotal")}: {String(Number(selected.feeSats ?? 0) + Number(selected.devSats ?? 0))} sats{selected.ownerFiat ? ` · ${formatFiat(selected.ownerFiat as FiatQuote)}` : ""}{selected.ownerSol ? ` · ${String(selected.ownerSol)} SOL` : ""}</p>
              {selected.escrowSolanaAddress ? <p className="small mono">{t(lang, "escrowPublicAddress")}: {String(selected.escrowSolanaAddress)}</p> : null}
              {selected.payoutStatus ? <p className="small">Payout: <Badge variant={selected.payoutStatus === "auto_settled" || selected.payoutStatus === "refund_sent" ? "success" : "warning"}>{String(selected.payoutStatus)}</Badge></p> : null}
              {selected.payoutError ? <p className="small error">{String(selected.payoutError)}</p> : null}
              <p className="mono">{t(lang, "paymentProof")}: {String(selected.paymentProof ?? selected.fundingRef ?? "—")}</p>
              {selected.fundingSolscan ? <a href={String(selected.fundingSolscan)} target="_blank" rel="noreferrer">{t(lang, "solscanLink")}</a> : null}
              {selected.payoutSolscan ? <a href={String(selected.payoutSolscan)} target="_blank" rel="noreferrer">{t(lang, "solscanLink")} · {t(lang, "releaseOnChain")}</a> : null}
              {selected.refundSolscan ? <a href={String(selected.refundSolscan)} target="_blank" rel="noreferrer">{t(lang, "solscanLink")} · {t(lang, "refundOnChain")}</a> : null}
              {(selected.state === "funded_locked" || selected.state === "delivered" || selected.state === "disputed") && selected.fundingMethod === "solana" && (
                <div className="stack">
                  <p className="small muted">{t(lang, "customSplitHint")}</p>
                  <Input value={customSplit.sellerLamports} onChange={(e) => setCustomSplit({ ...customSplit, sellerLamports: e.target.value })} placeholder="seller lamports" />
                  <Input value={customSplit.feeLamports} onChange={(e) => setCustomSplit({ ...customSplit, feeLamports: e.target.value })} placeholder="10% lamports" />
                  <Input value={customSplit.devLamports} onChange={(e) => setCustomSplit({ ...customSplit, devLamports: e.target.value })} placeholder="2% lamports" />
                  <Input value={customSplit.refundLamports} onChange={(e) => setCustomSplit({ ...customSplit, refundLamports: e.target.value })} placeholder="refund lamports" />
                  <Button variant="outline" onClick={() => api("/api/admin/escrows", { method: "POST", body: JSON.stringify({ orderId: selected.orderId, action: "custom_split", ...customSplit, note: actionNote }) }).then(() => { setCustomSplit({ sellerLamports: "", feeLamports: "", devLamports: "", refundLamports: "" }); setSelected(null); return loadEscrows(); }).catch((err: Error) => onError(err.message))}>{t(lang, "customSplit")}</Button>
                </div>
              )}
              <strong>{t(lang, "auditTimeline")}</strong>
              {(selected.timeline ?? []).map((event, index) => (
                <span key={index} className="small muted">{String(event.created_at ?? "")} · {String(event.action)} · {String(event.to_state)} · {String(event.detail ?? "")}</span>
              ))}
              <div className="row">
                {(selected.state === "awaiting_funding" || selected.state === "payment_submitted") && <Button onClick={() => setPendingAction("confirm_funding")}>{t(lang, "confirmLockFunding")}</Button>}
                {selected.state === "funded_locked" && <Button onClick={() => setPendingAction("deliver")}>{t(lang, "markDeliveredAdmin")}</Button>}
                {(selected.state === "delivered" || selected.state === "disputed") && <Button onClick={() => setPendingAction("release")}>{t(lang, "releaseOnChain")}</Button>}
                {(selected.state === "funded_locked" || selected.state === "delivered" || selected.state === "disputed") && <Button variant="destructive" onClick={() => setPendingAction("refund")}>{t(lang, "refundOnChain")}</Button>}
                {(selected.state === "payment_submitted" || selected.state === "funded_locked" || selected.state === "delivered") && <Button variant="outline" onClick={() => setPendingAction("dispute")}>{t(lang, "openDisputeAdmin")}</Button>}
                {(selected.state === "awaiting_funding" || selected.state === "payment_submitted") && <Button variant="destructive" onClick={() => setPendingAction("cancel")}>{t(lang, "cancelOrderAdmin")}</Button>}
                <Button variant="outline" onClick={() => setPendingAction("note")}>{t(lang, "postAdminNote")}</Button>
                {(selected.payoutStatus === "payout_failed" || selected.payoutStatus === "refund_failed") && <Button variant="outline" onClick={() => setPendingAction("retry_payout")}>{t(lang, "retryPayout")}</Button>}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pendingAction)} onOpenChange={(open) => { if (!open) { setPendingAction(null); setConfirmReceiptChecked(false); } }}>
        <DialogContent closeLabel={t(lang, "close")}>
          <DialogHeader>
            <DialogTitle>{t(lang, "confirmAction")}</DialogTitle>
            <DialogDescription>{pendingAction}</DialogDescription>
          </DialogHeader>
          {pendingAction === "confirm_funding" && (
            <div className="card pad stack" style={{ borderColor: "var(--warning, #d97706)" }}>
              <p className="small" style={{ color: "var(--warning, #d97706)" }}>{t(lang, "manualProofUnverified")}</p>
              {typeof selected?.paymentProof === "string" && selected.paymentProof ? <code className="small">{selected.paymentProof}</code> : null}
              <label className="check small">
                <input
                  type="checkbox"
                  checked={confirmReceiptChecked}
                  onChange={(e) => setConfirmReceiptChecked(e.target.checked)}
                />
                {t(lang, "manualProofChecklist")}
              </label>
            </div>
          )}
          <Label>{t(lang, "actionNote")}<Textarea value={actionNote} onChange={(e) => setActionNote(e.target.value)} /></Label>
          <DialogFooter>
            <Button
              disabled={pendingAction === "confirm_funding" && !confirmReceiptChecked}
              onClick={() => runEscrowAction().catch((err: Error) => onError(err.message))}
            >
              {t(lang, "confirmAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingAccess)} onOpenChange={(open) => { if (!open) setEditingAccess(null); }}>
        <DialogContent closeLabel={t(lang, "close")}>
          <DialogHeader>
            <DialogTitle>{editingAccess?.displayName}</DialogTitle>
            <DialogDescription>{editingAccess?.superAdmin ? t(lang, "superAdminLocked") : t(lang, "permissionsAdmin")}</DialogDescription>
          </DialogHeader>
          {editingAccess && !editingAccess.superAdmin && (
            <div className="stack">
              <Label>{t(lang, "roleLabel")}
                <Select value={editingAccess.role === "super_admin" ? "admin" : editingAccess.role} onValueChange={(role) => setEditingAccess({
                  ...editingAccess,
                  role,
                  permissions: {
                    manage_escrow: role === "escrow_manager" || role === "admin",
                    manage_listings: role === "moderator" || role === "admin",
                    manage_communities: role === "moderator" || role === "admin",
                    view_wallets: role === "admin",
                    manage_wallets: role === "admin",
                    manage_pqm: role === "admin",
                    manage_permissions: role === "admin",
                  },
                })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">{t(lang, "roleUser")}</SelectItem>
                    <SelectItem value="moderator">{t(lang, "roleModerator")}</SelectItem>
                    <SelectItem value="escrow_manager">{t(lang, "roleEscrowManager")}</SelectItem>
                    <SelectItem value="admin">{t(lang, "roleAdmin")}</SelectItem>
                  </SelectContent>
                </Select>
              </Label>
              {PERMISSION_KEYS.map((key) => (
                <label key={key} className="check">
                  <Switch checked={Boolean(editingAccess.permissions[key])} onCheckedChange={(checked) => setEditingAccess({ ...editingAccess, permissions: { ...editingAccess.permissions, [key]: checked } })} />
                  {permissionLabel(key)}
                </label>
              ))}
              <Button onClick={() => api("/api/admin/permissions", { method: "PATCH", body: JSON.stringify({ id: editingAccess.id, role: editingAccess.role, permissions: editingAccess.permissions }) }).then(() => { setEditingAccess(null); return refresh(); }).catch((err: Error) => onError(err.message))}>{t(lang, "savePermissions")}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
