"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { isLang, langChip, t, type Lang } from "@/lib/i18n";
import { LangFlag } from "@/components/LangFlag";
import { isOnlinePlace, locationLabel } from "@/lib/cities";
import { AdminPanel } from "@/components/AdminPanel";
import { FaqPanel } from "@/components/FaqPanel";
import { DonateDialog } from "@/components/DonateDialog";
import { WhitepaperDialog } from "@/components/WhitepaperDialog";
import { MeetupMapPicker, MeetupMapPreview } from "@/components/MeetupMapPicker";
import { ConnectedWalletPanel } from "@/components/ConnectedWalletPanel";
import { CakeLoginPanel } from "@/components/CakeLoginPanel";
import { copyToClipboard, openExternalUrl } from "@/lib/telegram-webapp";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { formatFiat, satsFromFiat, type FiatQuote, type SpotRates } from "@/lib/money";

type Tab = "market" | "communities" | "ranking" | "sell" | "orders" | "mint" | "faq" | "profile" | "admin";
type Fiat = FiatQuote;
type Listing = {
  id: string;
  sellerId: string;
  titlePl: string;
  titleEn: string;
  descriptionPl: string;
  descriptionEn: string;
  priceSats: number;
  fiat: Fiat;
  photoUrl: string | null;
  status: string;
  city: string | null;
  region: string | null;
  shipping: string | null;
  lightningAddress: string | null;
  lightningPay: string | null;
  cashuMint: string | null;
  cashuRequest: string | null;
  groupId: string | null;
  groupName: string | null;
  meetupLat?: number | null;
  meetupLng?: number | null;
  meetupLabel?: string | null;
  featured: boolean;
  seller: { id: string; name: string; username: string | null; rating: number | null; reviewCount: number; pqm?: number; tier?: string; founderMin?: number; progress?: number };
};
type EscrowView = {
  state: string;
  sellerSats: number;
  feeSats: number;
  devSats?: number;
  feeAddress: string;
  autoReleaseAt: string | null;
  payoutStatus: string | null;
  payoutError?: string | null;
  fundingMethod?: string | null;
  fundingSolscan?: string | null;
  payoutSolscan?: string | null;
  refundSolscan?: string | null;
  escrowSolanaAddress?: string | null;
  disputeReason: string | null;
};
type GroupCard = {
  id: string;
  name: string;
  description: string;
  region: string;
  city: string;
  telegramUrl: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  countryFlag?: string | null;
  memberCount: number;
  listingCount: number;
  verified?: boolean;
  joined?: boolean;
  creatorPqm?: number;
  creatorTier?: string;
  creatorProgress?: number;
};
type Order = {
  id: string;
  listingId: string;
  priceSats: number;
  fiat?: Fiat;
  status: string;
  paymentConfirmed: boolean;
  expiresAt: string | null;
  role: "buyer" | "seller";
  reviewRating: number | null;
  listing: { titlePl: string; titleEn: string; photoUrl: string | null };
  buyer: { name: string; username: string | null };
  seller: { name: string; username: string | null };
  escrow?: EscrowView;
  timeline?: Array<{ action: string; to_state: string; detail: string | null; created_at: string }>;
  split?: { sellerSats: number; feeSats: number; devSats?: number; feeAddress: string; sellerFiat?: Fiat; feeFiat?: Fiat; devFiat?: Fiat; ownerFiat?: Fiat; sellerSol?: string | null; feeSol?: string | null; devSol?: string | null; ownerSol?: string | null };
};
type User = {
  id: string;
  displayName: string;
  username: string | null;
  lightningAddress: string | null;
  lightningPay: string | null;
  cashuMint: string | null;
  cashuRequest: string | null;
  nostrNip05: string | null;
  xmrAddress?: string | null;
  btcAddress?: string | null;
  evmAddress?: string | null;
  cakeWalletAddress?: string | null;
  cakeWalletChain?: string | null;
  authProvider?: string;
  defaultCity: string | null;
  defaultRegion: string | null;
  language: string | null;
  kind: "telegram" | "cake" | "web";
};
type RegionCount = { name: string; count: number };
type CityCount = { region: string; name: string; count: number };
type PayTab = "bey" | "cashu" | "solana" | "xmr" | "btc" | "cake_pay";
type PayQuote = { address: string; amountSats: number; qrPayload: string; copy: string; deepLink: string };
type Checkout = {
  orderId: string;
  status: string;
  priceSats: number;
  fiat: Fiat;
  sellerFiat?: Fiat;
  feeFiat?: Fiat;
  devFiat?: Fiat;
  ownerFiat?: Fiat;
  expiresAt: string | null;
  preferredNetwork: "solana";
  sellerSats?: number;
  feeSats?: number;
  devSats?: number;
  ownerSats?: number;
  feeAddress?: string;
  feeLightning?: string;
  sellerBey?: string | null;
  sellerLightning?: string | null;
  sellerPayment?: PayQuote | null;
  sellerLightningPayment?: PayQuote | null;
  feePayment?: PayQuote;
  feeLightningPayment?: PayQuote;
  devPayment?: PayQuote;
  devLightningPayment?: PayQuote;
  cashu: { request: string; qrPayload: string; deepLink: string; mint: string | null; address?: string | null; copy: string };
  cakeWallet?: {
    xmr: { address: string | null; amount: string; uri: string | null; fiat: Fiat };
    btc: { address: string | null; amount: string; uri: string | null; fiat: Fiat };
  };
  solana: { address: string; amount?: string | null; feeAmount?: string | null; feeSol?: string | null; devSol?: string | null; ownerSol?: string | null; totalAmount?: string | null; amountSats?: number; feeSats?: number; devSats?: number; adminAddress?: string | null; devAddress?: string | null; status?: string | null; live?: boolean; reference?: string | null; memo?: string | null; qrPayload: string; deepLink: string; copy: string };
};
type WalletView = {
  solanaAddress: string;
  preferredNetwork: "solana";
  encryption: string;
  solanaQr: string;
  solBalance?: string;
  pqmSolana?: number;
};
type WalletHistory = {
  id: string;
  status: string;
  priceSats: number;
  fiat?: Fiat;
  paymentMethod: string | null;
  titlePl: string;
  titleEn: string;
  role: string;
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        initDataUnsafe?: { user?: { language_code?: string } };
        ready?: () => void;
        expand?: () => void;
        setHeaderColor?: (color: string) => void;
        setBackgroundColor?: (color: string) => void;
      };
    };
  }
}

const COUNTRY_OPTIONS = [
  { code: "DE", flag: "🇩🇪", name: "Deutschland / Germany" },
  { code: "PL", flag: "🇵🇱", name: "Polska / Poland" },
  { code: "AT", flag: "🇦🇹", name: "Österreich / Austria" },
  { code: "CH", flag: "🇨🇭", name: "Schweiz / Switzerland" },
  { code: "GB", flag: "🇬🇧", name: "United Kingdom" },
  { code: "US", flag: "🇺🇸", name: "United States" },
  { code: "UA", flag: "🇺🇦", name: "Україна / Ukraine" },
  { code: "RU", flag: "🇷🇺", name: "Россия / Russia" },
  { code: "FR", flag: "🇫🇷", name: "France" },
  { code: "NL", flag: "🇳🇱", name: "Nederland / Netherlands" },
  { code: "CZ", flag: "🇨🇿", name: "Česko / Czechia" },
  { code: "ES", flag: "🇪🇸", name: "España / Spain" },
  { code: "IT", flag: "🇮🇹", name: "Italia / Italy" },
  { code: "SE", flag: "🇸🇪", name: "Sverige / Sweden" },
  { code: "NO", flag: "🇳🇴", name: "Norge / Norway" },
  { code: "BE", flag: "🇧🇪", name: "België / Belgium" },
  { code: "CA", flag: "🇨🇦", name: "Canada" },
  { code: "OTHER", flag: "🌍", name: "Other / International" },
];

const emptyForm = {
  meetupLat: null as number | null,
  meetupLng: null as number | null,
  meetupLabel: "",
  titlePl: "",
  titleEn: "",
  descriptionPl: "",
  descriptionEn: "",
  priceSats: "10000",
  photoUrl: "",
  region: "",
  city: "",
  shipping: "",
  lightningAddress: "",
  lightningPay: "",
  cashuMint: "",
  cashuRequest: "",
  paymentUri: "",
  autoPost: true,
  groupId: "",
};

const LANGS: Lang[] = ["de", "pl", "en", "ru", "uk"];
const NAV: Tab[] = ["market", "communities", "ranking", "sell", "orders", "mint", "faq", "profile"];

function localeFor(lang: Lang) {
  return lang === "pl" ? "pl-PL" : lang === "de" ? "de-DE" : lang === "ru" ? "ru-RU" : lang === "uk" ? "uk-UA" : "en-US";
}

function sats(value: number, lang: Lang) {
  return `${value.toLocaleString(localeFor(lang))} sats`;
}

type MarketStats = {
  usersCount: number;
  activeListingsCount: number;
  soldListingsCount: number;
  activeEscrowCount: number;
  totalVolumeSats: number;
  volumeFiat: Fiat;
  communitiesCount: number;
  citiesCount: number;
  regionsCount: number;
  solanaWalletsCount: number;
  pqmHoldersCount: number;
};

function priceText(value: number, fiat: Fiat | undefined, lang: Lang) {
  return fiat ? `${sats(value, lang)} · ${formatFiat(fiat)}` : sats(value, lang);
}

function statusLabel(lang: Lang, status: string) {
  if (status === "awaiting_payment" || status === "awaiting_funding") return t(lang, "awaitingFunding");
  if (status === "payment_submitted") return t(lang, "paymentSubmitted");
  if (status === "paid_pending" || status === "funded_locked") return t(lang, "fundedLocked");
  if (status === "delivered") return t(lang, "delivered");
  if (status === "completed" || status === "released") return t(lang, "released");
  if (status === "cancelled") return t(lang, "cancelled");
  if (status === "disputed") return t(lang, "disputed");
  if (status === "refunded") return t(lang, "refunded");
  return status;
}

function tierLabel(lang: Lang, tier?: string) {
  if (tier === "founder") return t(lang, "tierFounder");
  if (tier === "council") return t(lang, "tierCouncil");
  if (tier === "sovereign") return t(lang, "tierSovereign");
  return t(lang, "tierStandard");
}

type LeaderboardGroup = {
  rank: number;
  id: string;
  name: string;
  city: string;
  region: string;
  countryCode?: string | null;
  countryName?: string | null;
  countryFlag?: string | null;
  telegramUrl?: string | null;
  activeListings: number;
  memberCount: number;
  completedOrders: number;
  volumeSats: number;
  fiat: Fiat;
};
type LeaderboardVolumeUser = {
  rank: number;
  id: string;
  displayName: string;
  username: string | null;
  city: string | null;
  region: string | null;
  orderCount: number;
  volumeSats: number;
  fiat: Fiat;
};
type LeaderboardHolder = {
  rank: number;
  id: string;
  displayName: string;
  username: string | null;
  city: string | null;
  region: string | null;
  tier: string;
  topTen: boolean;
  total: number;
  internal: number;
  solana: number;
};

type LeaderboardMe = {
  rank: number | null;
  qualified: boolean;
  remaining: number;
  total: number;
  internal: number;
  solana: number;
  tier: string;
  progress: number;
  founderMin: number;
};

function listingStatusLabel(lang: Lang, status: string) {
  if (status === "paused") return t(lang, "listingPaused");
  if (status === "active") return t(lang, "listingActive");
  return status;
}

function applyDocumentLang(lang: Lang) {
  document.documentElement.lang = lang;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "request_failed");
  return data;
}

function errorLabel(lang: Lang, code: string): string {
  const keys = {
    rate_limited: "rateLimited",
    otp_telegram_only: "adminCodeViaBot",
    telegram_login_required: "telegramLoginRequired",
    account_required: "telegramLoginRequired",
    reserved_handle: "reservedHandle",
    reserved_address: "reservedAddress",
    verification_acknowledgement_required: "verificationRequired",
    shared_token_disabled: "sharedTokenDisabled",
    invalid_tx_hash: "invalidTxHash",
    payload_too_large: "payloadTooLarge",
    address_taken: "addressTaken",
    login_expired: "loginExpired",
    bot_token_missing: "botTokenMissing",
    location_required: "placeRequired",
    invalid_location: "placeRequired",
    invalid_group: "invalidGroupName",
    invalid_group_name: "invalidGroupName",
    invalid_telegram: "invalidTelegram",
    join_required: "joinRequired",
    invalid_post: "invalidPost",
    wallet_frozen: "frozenHint",
    invalid_listing: "invalidListing",
    invalid_title: "invalidTitle",
    invalid_description: "invalidDescription",
    invalid_price: "invalidPrice",
    invalid_photo: "invalidPhoto",
    invalid_lightning: "invalidLightning",
    invalid_mint: "invalidMint",
    invalid_cashu_request: "invalidCashuRequest",
    invalid_payment_uri: "invalidPaymentUri",
    invalid_image: "invalidImage",
    invalid_body: "invalidBody",
    invalid_amount: "invalidAmount",
    invalid_proof: "invalidProof",
    invalid_method: "invalidMethod",
    invalid_status: "invalidStatus",
    invalid_rating: "invalidRating",
    invalid_network: "invalidNetwork",
    invalid_language: "invalidLanguage",
    invalid_nip05: "invalidNip05",
    invalid_code: "invalidCode",
    invalid_token: "invalidToken",
    invalid_init_data: "invalidLogin",
    invalid_telegram_login: "invalidLogin",
    invalid_app_url: "invalidAppUrl",
    invalid_announcement: "invalidAnnouncement",
    invalid_solana_mint: "invalidSolanaMint",
    invalid_destination: "invalidDestination",
    not_found: "notFound",
    forbidden: "forbiddenAction",
    request_failed: "requestFailed",
    payment_unverified: "paymentUnverified",
    invalid_cashu_token: "invalidCashu",
    payment_addresses_required: "paymentAddressesRequired",
    invalid_lightning_pay: "invalidLightningPay",
    invalid_solana_tx: "paymentUnverified",
    wallet_missing: "walletMissing",
    quote_unpaid: "pendingMint",
    quote_missing: "pendingMint",
    mint_failed: "requestFailed",
  } as const;
  const key = keys[code as keyof typeof keys];
  if (key) return t(lang, key);
  if (/^[a-z0-9_]+$/.test(code)) return t(lang, "requestFailed");
  return code;
}

export function MarketApp() {
  const [lang, setLang] = useState<Lang>("de");
  const [tab, setTab] = useState<Tab>("market");
  const [user, setUser] = useState<User | null>(null);
  const [needsAccount, setNeedsAccount] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [loginWait, setLoginWait] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [widgetReady, setWidgetReady] = useState(false);
  const widgetHost = useRef<HTMLDivElement | null>(null);
  const loginNonce = useRef("");
  const [listings, setListings] = useState<Listing[]>([]);
  const [mine, setMine] = useState<Listing[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [sort, setSort] = useState("new");
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [regions, setRegions] = useState<RegionCount[]>([]);
  const [cities, setCities] = useState<CityCount[]>([]);
  const [placeQuery, setPlaceQuery] = useState("");
  const [cityReady, setCityReady] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [payTab, setPayTab] = useState<PayTab>("bey");
  const [rates, setRates] = useState<SpotRates | null>(null);
  const [priceUnit, setPriceUnit] = useState<"sats" | "PLN" | "EUR" | "USD">("sats");
  const [priceInput, setPriceInput] = useState("10000");
  const [sellerQr, setSellerQr] = useState("");
  const [feeQr, setFeeQr] = useState("");
  const [devQr, setDevQr] = useState("");
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [walletHistory, setWalletHistory] = useState<WalletHistory[]>([]);
  const [walletQr, setWalletQr] = useState("");
  const [qr, setQr] = useState("");
  const [proof, setProof] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({ displayName: "", lightningAddress: "", lightningPay: "", nostrNip05: "", xmrAddress: "", btcAddress: "", defaultRegion: "", defaultCity: "" });
  const [donateOpen, setDonateOpen] = useState(false);
  const [whitepaperOpen, setWhitepaperOpen] = useState(false);
  const [saveAddressesToProfile, setSaveAddressesToProfile] = useState(true);
  const [stats, setStats] = useState({ sales: 0, rating: null as number | null, reviews: 0 });
  const [bot, setBot] = useState<Record<string, unknown> | null>(null);
  const [now, setNow] = useState(Date.now());
  const [isAdmin, setIsAdmin] = useState(false);
  const [staff, setStaff] = useState<{ role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null>(null);
  const [groups, setGroups] = useState<GroupCard[]>([]);
  const [marketStats, setMarketStats] = useState<MarketStats | null>(null);
  const [groupFilter, setGroupFilter] = useState("");
  const [openGroup, setOpenGroup] = useState<(GroupCard & { listings?: Listing[]; posts?: Array<{ id: string; body: string; author: string }> }) | null>(null);
  const [groupForm, setGroupForm] = useState({ name: "", description: "", region: "", city: "", telegramUrl: "", countryCode: "DE", countryName: "Deutschland / Germany", countryFlag: "🇩🇪" });
  const [postBody, setPostBody] = useState("");
  const [mintStatus, setMintStatus] = useState<Record<string, unknown> | null>(null);
  const [mintAmount, setMintAmount] = useState("1000");
  const [mintQuote, setMintQuote] = useState<{ quote: string; amount: number; state: string; fiat?: Fiat; payment?: PayQuote; feeAddress?: string } | null>(null);
  const [mintQuotes, setMintQuotes] = useState<Array<{ id: string; amount: number; state: string; fiat?: Fiat; paymentNote?: string | null }>>([]);
  const [mintReference, setMintReference] = useState("");
  const [mintQr, setMintQr] = useState("");
  const [issuedCashu, setIssuedCashu] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [manualConfirmChecks, setManualConfirmChecks] = useState<Record<string, boolean>>({});
  const [disputeReason, setDisputeReason] = useState("");
  const [claimOutputs, setClaimOutputs] = useState("");
  const [pqm, setPqm] = useState<{ balance: number; tier: string; progress: number; founderMin: number; nextTier?: string | null; nextMin?: number | null; qualified?: boolean; remaining?: number; internal?: number; solana?: number } | null>(null);
  const [holders, setHolders] = useState<LeaderboardHolder[]>([]);
  const [topGroups, setTopGroups] = useState<LeaderboardGroup[]>([]);
  const [topUsers, setTopUsers] = useState<LeaderboardVolumeUser[]>([]);
  const [rankSubTab, setRankSubTab] = useState<"groups" | "volume" | "pqm">("groups");
  const [leaderMe, setLeaderMe] = useState<LeaderboardMe | null>(null);
  const [leaderEmpty, setLeaderEmpty] = useState(true);
  const [walletFrozen, setWalletFrozen] = useState(false);

  const titleOf = (listing: { titlePl: string; titleEn: string }) => (lang === "pl" ? listing.titlePl : listing.titleEn || listing.titlePl);
  const descOf = (listing: Listing) => (lang === "pl" ? listing.descriptionPl : listing.descriptionEn);

  function chooseLang(next: Lang, persistProfile = true) {
    setLang(next);
    localStorage.setItem("pq_lang", next);
    applyDocumentLang(next);
    if (persistProfile && user) {
      api("/api/profile", { method: "PATCH", body: JSON.stringify({ language: next }) }).catch(() => undefined);
    }
  }

  async function refreshListings() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (min) params.set("min", min);
    if (max) params.set("max", max);
    params.set("sort", sort);
    if (region) params.set("region", region);
    if (city) params.set("city", city);
    if (groupFilter) params.set("group", groupFilter);
    const data = await api<{ listings: Listing[]; regions?: RegionCount[]; cities?: CityCount[] }>(`/api/listings?${params}`);
    setListings(data.listings);
    if (data.regions) setRegions(data.regions);
    if (data.cities) setCities(data.cities);
  }

  async function refreshLocations() {
    const data = await api<{ regions: RegionCount[]; cities: CityCount[] }>("/api/locations");
    setRegions(data.regions);
    setCities(data.cities);
  }

  async function refreshMine() {
    const data = await api<{ listings: Listing[] }>("/api/listings?mine=1");
    setMine(data.listings);
  }

  async function refreshOrders() {
    const data = await api<{ orders: Order[] }>("/api/orders");
    setOrders(data.orders);
  }

  async function refreshGroups() {
    const data = await api<{ groups: GroupCard[] }>("/api/groups");
    setGroups(data.groups);
  }

  async function refreshStats() {
    const data = await api<{ stats: MarketStats }>("/api/stats");
    setMarketStats(data.stats);
  }

  async function refreshMint() {
    setMintStatus(await api<Record<string, unknown>>("/api/mint/status"));
  }

  async function refreshLeaderboard(live = false) {
    const data = await api<{ topGroups?: LeaderboardGroup[]; topUsers?: LeaderboardVolumeUser[]; holders: LeaderboardHolder[]; me: LeaderboardMe | null; empty: boolean }>(`/api/pqm/leaderboard${live ? "?refresh=1" : ""}`);
    setTopGroups(data.topGroups ?? []);
    setTopUsers(data.topUsers ?? []);
    setHolders(data.holders);
    setLeaderMe(data.me);
    setLeaderEmpty(data.empty);
  }

  async function refreshWallet(live = false) {
    const data = await api<{ wallet: WalletView; history: WalletHistory[] }>(`/api/wallet${live ? "?refresh=1" : ""}`);
    setWallet(data.wallet);
    setWalletHistory(data.history);
  }

  async function refreshMintQuotes() {
    const data = await api<{ quotes: Array<{ id: string; amount: number; state: string; fiat?: Fiat; paymentNote?: string | null }> }>("/api/mint/quotes");
    setMintQuotes(data.quotes);
  }

  async function refreshProfile() {
    const data = await api<{ user: User; stats: { sales: number; rating: number | null; reviews: number }; pqm?: { balance: number; tier: string; progress: number; founderMin: number; nextTier?: string | null; nextMin?: number | null; qualified?: boolean; remaining?: number; internal?: number; solana?: number }; walletFrozen?: boolean }>("/api/profile");
    if (data.pqm) setPqm(data.pqm);
    setWalletFrozen(Boolean(data.walletFrozen));
    setUser(data.user);
    setStats(data.stats);
    setProfileForm({
      displayName: data.user.displayName,
      lightningAddress: data.user.lightningAddress ?? "",
      lightningPay: data.user.lightningPay ?? "",
      nostrNip05: data.user.nostrNip05 ?? "",
      xmrAddress: data.user.xmrAddress ?? "",
      btcAddress: data.user.btcAddress ?? "",
      defaultRegion: data.user.defaultRegion ?? "",
      defaultCity: data.user.defaultCity ?? "",
    });
    setForm((current) => ({
      ...current,
      lightningAddress: current.lightningAddress || data.user.lightningAddress || "",
      lightningPay: current.lightningPay || data.user.lightningPay || "",
    }));
  }

  useEffect(() => {
    const saved = localStorage.getItem("pq_lang");
    const initial = isLang(saved) ? saved : "de";
    setLang(initial);
    applyDocumentLang(initial);
    if (window.matchMedia("(max-width: 900px)").matches) setFiltersOpen(false);
    const params = new URLSearchParams(window.location.search);
    const webApp = window.Telegram?.WebApp;
    const tgStartParam = (webApp?.initDataUnsafe as { start_param?: string } | undefined)?.start_param ?? "";
    const startTab = params.get("tab") || (tgStartParam.startsWith("tab_") ? tgStartParam.slice(4) : "");
    const openModal = params.get("open") || (tgStartParam.startsWith("open_") ? tgStartParam.slice(5) : "");
    if (startTab === "wallet") {
      setTab("profile");
      window.setTimeout(() => document.getElementById("wallet-panel")?.scrollIntoView({ behavior: "smooth" }), 450);
    } else if (startTab === "whitepaper" || openModal === "whitepaper") {
      setWhitepaperOpen(true);
    } else if (startTab === "sell" || startTab === "orders" || startTab === "profile" || startTab === "communities" || startTab === "ranking" || startTab === "mint" || startTab === "faq" || startTab === "admin" || startTab === "market") {
      setTab(startTab);
    }
    if (openModal === "support") {
      setDonateOpen(true);
    } else if (openModal === "cakepay") {
      setTab("profile");
      window.setTimeout(() => document.getElementById("cake-pay-panel")?.scrollIntoView({ behavior: "smooth" }), 450);
    }
    const listingId = params.get("listing");
    const loginState = params.get("login");
    webApp?.ready?.();
    webApp?.expand?.();
    webApp?.setHeaderColor?.("#09090b");
    webApp?.setBackgroundColor?.("#070b10");
    const initData = webApp?.initData ?? "";
    const boot = initData
      ? api<{ user: User | null; needsAccount: boolean; isAdmin?: boolean; staff?: { role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null }>("/api/session", { method: "POST", body: JSON.stringify({ initData }) })
      : api<{ user: User | null; needsAccount: boolean; isAdmin?: boolean; staff?: { role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null }>("/api/session");
    boot
      .then(async (session) => {
        setUser(session.user);
        setNeedsAccount(!session.user);
        setIsAdmin(Boolean(session.isAdmin));
        setStaff(session.staff ?? null);
        if (!isLang(saved) && isLang(session.user?.language)) {
          const profileLang = session.user.language;
          setLang(profileLang);
          applyDocumentLang(profileLang);
        } else if (isLang(saved) && session.user && session.user.language !== saved) {
          api("/api/profile", { method: "PATCH", body: JSON.stringify({ language: saved }) }).catch(() => undefined);
        }
        setCityReady(true);
        await Promise.all([
          refreshListings(),
          refreshLocations(),
          refreshGroups(),
          refreshMint(),
          refreshLeaderboard(),
          refreshStats().catch(() => undefined),
          api<SpotRates>("/api/rates").then(setRates).catch(() => undefined),
        ]);
        const adminState = await api<{ isAdmin: boolean }>("/api/admin/login").catch(() => ({ isAdmin: false }));
        setIsAdmin(Boolean(session.isAdmin || adminState.isAdmin));
        if (adminState.isAdmin && !session.staff) {
          const refreshed = await api<{ staff?: { role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null }>("/api/session").catch(() => ({ staff: null }));
          setStaff(refreshed.staff ?? { role: "super_admin", superAdmin: true, permissions: {} });
        }
        if (session.user) {
          await Promise.all([refreshOrders(), refreshProfile(), refreshMine(), refreshWallet()]);
        }
        if (session.isAdmin || adminState.isAdmin) setBot(await api<Record<string, unknown>>("/api/bot/status"));
        if (listingId) {
          const detail = await api<{ listing: Listing }>(`/api/listings/${listingId}`);
          setSelected(detail.listing);
        }
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const hashAdminToken = hashParams.get("admin_token") ?? "";
        if (/^[A-Za-z0-9_-]{32,128}$/.test(hashAdminToken)) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
          const unlocked = await api<{ ok?: boolean }>("/api/admin/login", {
            method: "POST",
            body: JSON.stringify({ action: "verify_otp", code: hashAdminToken }),
          }).catch(() => null);
          if (unlocked?.ok) {
            const refreshed = await api<{ staff?: { role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null }>("/api/session").catch(() => null);
            setStaff(refreshed?.staff ?? { role: "super_admin", superAdmin: true, permissions: {} });
            setIsAdmin(true);
            setTab("admin");
            setNotice(t(initial, "adminUnlocked"));
          } else {
            setError(t(initial, "loginExpired"));
          }
        }
        const hashCode = hashParams.get("login_code") ?? "";
        if (/^[0-9a-f]{48}$/.test(hashCode)) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
          const linked = await api<{ user: User | null; isAdmin?: boolean }>("/api/auth/telegram/callback", {
            method: "POST",
            body: JSON.stringify({ code: hashCode }),
          }).catch(() => null);
          if (linked?.user) {
            setUser(linked.user);
            setNeedsAccount(false);
            setIsAdmin(Boolean(linked.isAdmin));
            await Promise.all([refreshOrders(), refreshProfile(), refreshMine(), refreshWallet()]);
          } else {
            setError(t(initial, "loginExpired"));
          }
        } else if (loginState === "expired") setError(t(initial, "loginExpired"));
      })
      .catch((err: Error) => {
        setCityReady(true);
        setError(err.message);
      });
  }, []);

  useEffect(() => {
    const consumeHashLogin = () => {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const hashAdminToken = hashParams.get("admin_token") ?? "";
      if (/^[A-Za-z0-9_-]{32,128}$/.test(hashAdminToken)) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        api<{ ok?: boolean }>("/api/admin/login", {
          method: "POST",
          body: JSON.stringify({ action: "verify_otp", code: hashAdminToken }),
        })
          .then(() => api<{ staff?: { role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null }>("/api/session"))
          .then((refreshed) => {
            setStaff(refreshed.staff ?? { role: "super_admin", superAdmin: true, permissions: {} });
            setIsAdmin(true);
            setTab("admin");
            setNotice(t(lang, "adminUnlocked"));
          })
          .catch(() => setError(t(lang, "loginExpired")));
        return;
      }
      const hashCode = hashParams.get("login_code") ?? "";
      if (!/^[0-9a-f]{48}$/.test(hashCode)) return;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      api<{ user: User | null; isAdmin?: boolean }>("/api/auth/telegram/callback", {
        method: "POST",
        body: JSON.stringify({ code: hashCode }),
      })
        .then(async (linked) => {
          if (!linked.user) {
            setError(t(lang, "loginExpired"));
            return;
          }
          setUser(linked.user);
          setNeedsAccount(false);
          setIsAdmin(Boolean(linked.isAdmin));
          await Promise.all([refreshOrders(), refreshProfile(), refreshMine(), refreshWallet()]);
        })
        .catch(() => setError(t(lang, "loginExpired")));
    };
    window.addEventListener("hashchange", consumeHashLogin);
    return () => window.removeEventListener("hashchange", consumeHashLogin);
  }, [lang]);

  useEffect(() => {
    if (!cityReady) return;
    refreshListings().catch((err: Error) => setError(err.message));
    refreshGroups().catch(() => undefined);
    refreshStats().catch(() => undefined);
  }, [query, min, max, sort, region, city, groupFilter, cityReady]);

  useEffect(() => {
    if (tab === "ranking") refreshLeaderboard().catch((err: Error) => setError(err.message));
    if (tab === "profile" && user) refreshWallet(true).catch((err: Error) => setError(err.message));
    if (tab === "mint" && user) refreshMintQuotes().catch((err: Error) => setError(err.message));
    if (tab === "sell" && user && !editingId) {
      setForm((current) => ({
        ...current,
        lightningAddress: user.lightningAddress || "",
        lightningPay: user.lightningPay || "",
      }));
    }
  }, [tab, user?.id, user?.lightningAddress, user?.lightningPay, editingId]);

  useEffect(() => {
    if (tab !== "orders" || !user) return;
    const timer = window.setInterval(() => {
      refreshOrders().catch(() => undefined);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [tab, user?.id]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      refreshStats().catch(() => undefined);
    }, 20_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshStats().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    const payload =
      payTab === "bey" ? checkout?.sellerPayment?.qrPayload
      : payTab === "cashu" ? checkout?.cashu.qrPayload
      : payTab === "xmr" ? checkout?.cakeWallet?.xmr.uri
      : payTab === "btc" ? checkout?.cakeWallet?.btc.uri
      : checkout?.solana.qrPayload;
    if (!payload) setQr("");
    else QRCode.toDataURL(payload, { margin: 2, width: 480, color: { dark: "#000000", light: "#ffffff" } }).then(setQr).catch(() => setQr(""));
    const feePayload = checkout?.feePayment?.qrPayload;
    if (!feePayload) setFeeQr("");
    else QRCode.toDataURL(feePayload, { margin: 2, width: 480, color: { dark: "#000000", light: "#ffffff" } }).then(setFeeQr).catch(() => setFeeQr(""));
    const devPayload = checkout?.devPayment?.qrPayload;
    if (!devPayload) setDevQr("");
    else QRCode.toDataURL(devPayload, { margin: 2, width: 480, color: { dark: "#000000", light: "#ffffff" } }).then(setDevQr).catch(() => setDevQr(""));
    const sellerPayload = checkout?.sellerPayment?.qrPayload;
    if (!sellerPayload) setSellerQr("");
    else QRCode.toDataURL(sellerPayload, { margin: 2, width: 480, color: { dark: "#000000", light: "#ffffff" } }).then(setSellerQr).catch(() => setSellerQr(""));
  }, [checkout, payTab]);

  useEffect(() => {
    const payload = wallet?.solanaQr;
    if (!payload) {
      setWalletQr("");
      return;
    }
    QRCode.toDataURL(payload, { margin: 2, width: 480, color: { dark: "#000000", light: "#ffffff" } })
      .then(setWalletQr)
      .catch(() => setWalletQr(""));
  }, [wallet]);

  useEffect(() => {
    const payload = mintQuote?.payment?.qrPayload;
    if (!payload) {
      setMintQr("");
      return;
    }
    QRCode.toDataURL(payload, { margin: 2, width: 480, color: { dark: "#000000", light: "#ffffff" } })
      .then(setMintQr)
      .catch(() => setMintQr(""));
  }, [mintQuote]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const countdown = useMemo(() => {
    if (!checkout?.expiresAt) return "";
    const left = Math.max(0, new Date(checkout.expiresAt).getTime() - now);
    const minutes = Math.floor(left / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }, [checkout, now]);

  async function openListing(id: string) {
    const detail = await api<{ listing: Listing }>(`/api/listings/${id}`);
    setSelected(detail.listing);
  }

  async function finishTelegramLogin(session: { user: User | null; isAdmin?: boolean }) {
    if (!session.user) return;
    setUser(session.user);
    setNeedsAccount(false);
    setAccountOpen(false);
    setLoginWait(false);
    setIsAdmin(Boolean(session.isAdmin));
    await api("/api/profile", { method: "PATCH", body: JSON.stringify({ language: lang }) }).catch(() => undefined);
    await Promise.all([refreshOrders(), refreshProfile(), refreshMine(), refreshWallet()]);
    if (session.isAdmin) setBot(await api<Record<string, unknown>>("/api/bot/status").catch(() => null));
  }

  async function startBotLogin() {
    setError("");
    setLoginError("");
    const started = await api<{ nonce: string; botUrl: string }>("/api/auth/telegram/start", { method: "POST", body: "{}" });
    loginNonce.current = started.nonce;
    setLoginWait(true);
    window.open(started.botUrl, "_blank", "noopener,noreferrer");
  }

  useEffect(() => {
    if (!loginWait || !loginNonce.current) return;
    const timer = window.setInterval(() => {
      api<{ pending?: boolean; user: User | null; isAdmin?: boolean }>("/api/auth/telegram/status", {
        method: "POST",
        body: JSON.stringify({ nonce: loginNonce.current }),
      }).then((session) => {
        if (session.pending || !session.user) return;
        loginNonce.current = "";
        return finishTelegramLogin(session);
      }).catch((err: Error) => {
        if (err.message === "login_expired") {
          loginNonce.current = "";
          setLoginWait(false);
          setLoginError(t(lang, "loginExpired"));
        }
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [loginWait, lang]);

  useEffect(() => {
    if (!accountOpen || !widgetHost.current) return;
    const host = widgetHost.current;
    host.replaceChildren();
    setWidgetReady(false);
    const localHost = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
    if (localHost) return;
    const callbackName = "pqTelegramAuth";
    (window as unknown as Record<string, unknown>)[callbackName] = (payload: Record<string, unknown>) => {
      api<{ user: User; isAdmin?: boolean }>("/api/auth/telegram/widget", { method: "POST", body: JSON.stringify(payload) })
        .then((session) => finishTelegramLogin(session))
        .catch((err: Error) => setLoginError(err.message === "bot_token_missing" ? t(lang, "botTokenMissing") : err.message));
    };
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", "PQMarketBot");
    script.setAttribute("data-size", "large");
    script.setAttribute("data-onauth", `${callbackName}(user)`);
    script.setAttribute("data-request-access", "write");
    host.appendChild(script);
    const timer = window.setTimeout(() => {
      const text = host.textContent ?? "";
      const iframe = host.querySelector("iframe");
      if (/bot domain invalid/i.test(text) || !iframe) {
        host.replaceChildren();
        setWidgetReady(false);
        return;
      }
      setWidgetReady(true);
    }, 1200);
    return () => {
      window.clearTimeout(timer);
      host.replaceChildren();
      delete (window as unknown as Record<string, unknown>)[callbackName];
    };
  }, [accountOpen, lang]);

  function requireAccount(): boolean {
    if (user) return true;
    setAccountOpen(true);
    return false;
  }

  async function buy(listing: Listing) {
    if (!requireAccount()) return;
    setError("");
    const created = await api<{ orderId: string }>("/api/orders", { method: "POST", body: JSON.stringify({ listingId: listing.id }) });
    const quote = await api<Checkout>(`/api/orders/${created.orderId}/checkout`, { method: "POST", body: "{}" });
    setCheckout(quote);
    setSelected(null);
    setTab("orders");
    await Promise.all([refreshOrders(), refreshStats()]);
  }

  async function openCheckout(orderId: string) {
    const quote = await api<Checkout>(`/api/orders/${orderId}/checkout`, { method: "POST", body: "{}" });
    setCheckout(quote);
    setPayTab("bey");
    setProof("");
  }

  async function submitProof(method: PayTab | "manual" = payTab, submitted = proof) {
    if (!checkout) return;
    if (method === "cashu" && !/^cashu[AB]/.test(submitted.trim())) throw new Error("invalid_cashu_token");
    await api(`/api/orders/${checkout.orderId}/proof`, {
      method: "POST",
      body: JSON.stringify({ method, proof: submitted }),
    });
    setNotice(method === "cashu" || method === "solana" ? t(lang, "paymentConfirmed") : t(lang, "paymentSent"));
    setCheckout(null);
    await Promise.all([refreshOrders(), refreshWallet(), refreshStats()]);
  }

  function satsFromPriceInput(unit: "sats" | "PLN" | "EUR" | "USD", raw: string) {
    const amount = Number(raw.replace(/[\s\u00a0]/g, "").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    if (unit === "sats") return Math.round(amount);
    if (!rates) return 0;
    const perBtc = unit === "PLN" ? rates.plnPerBtc : unit === "EUR" ? rates.eurPerBtc : rates.usdPerBtc;
    return satsFromFiat(amount, perBtc);
  }

  function previewFiat(amountSats: number): Fiat | null {
    if (!rates || amountSats <= 0) return null;
    const btc = amountSats / 100_000_000;
    return {
      eur: Math.round(btc * rates.eurPerBtc * 100) / 100,
      usd: Math.round(btc * rates.usdPerBtc * 100) / 100,
      pln: Math.round(btc * rates.plnPerBtc * 100) / 100,
      source: rates.source,
    };
  }

  async function orderAction(orderId: string, action: string, extra?: Record<string, unknown>) {
    await api(`/api/orders/${orderId}/action`, { method: "POST", body: JSON.stringify({ action, ...extra }) });
    await Promise.all([refreshOrders(), refreshStats()]);
  }

  async function saveListing() {
    if (!requireAccount()) return;
    setError("");
    if (!form.region.trim() || !form.city.trim() || isOnlinePlace(form.region) || isOnlinePlace(form.city)) {
      setError(t(lang, "locationRequired"));
      return;
    }
    const title = form.titlePl.trim() || form.titleEn.trim();
    const description = form.descriptionPl.trim() || form.descriptionEn.trim();
    if (title.length < 3) {
      setError("invalid_title");
      return;
    }
    if (description.length < 3) {
      setError("invalid_description");
      return;
    }
    const priceSats = satsFromPriceInput(priceUnit, priceInput);
    if (!Number.isInteger(priceSats) || priceSats < 1) {
      setError("invalid_price");
      return;
    }
    if (!form.lightningAddress.trim() || !form.lightningPay.trim()) {
      setError("payment_addresses_required");
      return;
    }
    const payload = {
      ...form,
      title,
      description,
      titlePl: title,
      titleEn: title,
      descriptionPl: description,
      descriptionEn: description,
      meetupLat: form.meetupLat,
      meetupLng: form.meetupLng,
      meetupLabel: form.meetupLabel.trim(),
      photoUrl: form.photoUrl.trim() === "https://" ? "" : form.photoUrl.trim(),
      lightningAddress: form.lightningAddress.trim(),
      lightningPay: form.lightningPay.trim(),
      paymentUri: form.paymentUri.trim(),
      groupId: form.groupId.trim(),
      region: form.region.trim(),
      city: form.city.trim(),
      priceSats,
    };
    if (editingId) {
      await api(`/api/listings/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
      setNotice(t(lang, "listingUpdated"));
    } else {
      const created = await api<{ posted: boolean }>("/api/listings", { method: "POST", body: JSON.stringify(payload) });
      setNotice(created.posted ? t(lang, "listingPosted") : t(lang, "listingSaved"));
    }
    if (saveAddressesToProfile) {
      await api("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          lightningAddress: payload.lightningAddress,
          lightningPay: payload.lightningPay,
        }),
      });
      await refreshProfile();
    }
    setForm({
      ...emptyForm,
      lightningAddress: payload.lightningAddress,
      lightningPay: payload.lightningPay,
    });
    setPriceUnit("sats");
    setPriceInput("10000");
    setEditingId(null);
    await Promise.all([refreshListings(), refreshMine(), refreshLocations(), refreshStats()]);
    setTab("market");
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("read_failed"));
      reader.readAsDataURL(file);
    });
    const uploaded = await api<{ photoUrl: string }>("/api/upload", { method: "POST", body: JSON.stringify({ dataUrl }) });
    setForm((current) => ({ ...current, photoUrl: uploaded.photoUrl }));
  }

  async function setup(action: string) {
    setError("");
    try {
      await api("/api/bot/setup", { method: "POST", body: JSON.stringify({ action, appUrl: window.location.origin }) });
      setNotice(t(lang, "setupDone"));
      setBot(await api<Record<string, unknown>>("/api/bot/status"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "setup_failed");
    }
  }

  const placeNeedle = placeQuery.trim().toLocaleLowerCase("pl-PL");
  const visibleRegions = regions.filter((item) => !placeNeedle || item.name.toLocaleLowerCase("pl-PL").includes(placeNeedle));
  const visibleCities = cities.filter((item) => {
    if (isOnlinePlace(item.region) || isOnlinePlace(item.name)) return false;
    if (region && item.region.toLocaleLowerCase("pl-PL") !== region.toLocaleLowerCase("pl-PL")) return false;
    if (!region && item.count === 0) return false;
    if (placeNeedle && !item.name.toLocaleLowerCase("pl-PL").includes(placeNeedle) && !item.region.toLocaleLowerCase("pl-PL").includes(placeNeedle)) return false;
    return true;
  }).slice(0, region ? 40 : 12);
  const regionChoices = regions.map((item) => item.name);
  const cityChoices = cities.filter((item) => !isOnlinePlace(item.region) && !isOnlinePlace(item.name) && (!form.region || item.region.toLocaleLowerCase("pl-PL") === form.region.toLocaleLowerCase("pl-PL")));

  function applyLocation(nextRegion: string, nextCity = "") {
    setRegion(nextRegion);
    setCity(nextCity);
  }

  const languageSwitch = (
    <div className="lang" role="group" aria-label={t(lang, "language")}>
      {LANGS.map((item) => (
        <button key={item} className={lang === item ? "on" : ""} onClick={() => chooseLang(item)} aria-label={langChip(item)}><LangFlag lang={item} /><span>{langChip(item)}</span></button>
      ))}
    </div>
  );

  return (
    <div className={accountOpen || selected || openGroup || checkout || donateOpen || whitepaperOpen ? "shell modal-open" : "shell"}>
      <header className="top">
        <div className="brand">
          <strong>PQ MARKET</strong>
        </div>
        <nav className="topnav">
          {[...NAV, ...(isAdmin ? (["admin"] as Tab[]) : [])].map((item) => (
            <button key={item} className={tab === item ? "on" : ""} onClick={() => { setTab(item); setNotice(""); }}>{t(lang, item)}</button>
          ))}
        </nav>
        <div className="top-actions">
          <Button variant="outline" size="sm" onClick={() => setDonateOpen(true)}>{t(lang, "donate")}</Button>
          <a className="group-badge" href="https://t.me/postquantum_marketplace" target="_blank" rel="noreferrer">@postquantum_marketplace</a>
          <button className="account-chip" onClick={() => (user ? setTab("profile") : (setLoginError(""), setAccountOpen(true)))}>
            {user ? user.displayName : t(lang, "account")}
          </button>
          {languageSwitch}
        </div>
      </header>

      {needsAccount && <div className="banner">{t(lang, "browseBanner")}</div>}
      {notice && <p className="notice">{notice}</p>}
      {error && <p className="error">{errorLabel(lang, error)}</p>}

      {tab === "market" && (
        <>
        <section className="card city-bar">
          <div className="city-bar-head">
            <strong>{t(lang, "region")}</strong>
            {user?.defaultCity && !isOnlinePlace(user.defaultCity) && (
              <Button variant="outline" style={{ width: "auto" }} onClick={() => applyLocation(user.defaultRegion ?? "", user.defaultCity ?? "")}>
                {t(lang, "myCity")}: {`${user.defaultCity}, ${user.defaultRegion}`}
              </Button>
            )}
          </div>
          <div className="row">
            <select value={region} onChange={(e) => applyLocation(e.target.value)} aria-label={t(lang, "region")}>
              <option value="">{t(lang, "allCities")}</option>
              {regions.filter((item) => !isOnlinePlace(item.name)).map((item) => (
                <option key={item.name} value={item.name}>{item.name} ({item.count})</option>
              ))}
            </select>
            <select value={city && region ? `${region}|||${city}` : ""} onChange={(e) => {
              if (!e.target.value) {
                setCity("");
                return;
              }
              const [nextRegion, nextCity] = e.target.value.split("|||");
              applyLocation(nextRegion, nextCity);
            }} aria-label={t(lang, "city")}>
              <option value="">{region ? t(lang, "city") : t(lang, "topCities")}</option>
              {visibleCities.map((item) => (
                <option key={`${item.region}-${item.name}`} value={`${item.region}|||${item.name}`}>{item.name}, {item.region} ({item.count})</option>
              ))}
            </select>
          </div>
          <input className="field place-search" value={placeQuery} onChange={(e) => setPlaceQuery(e.target.value)} placeholder={t(lang, "placeSearch")} />
          <div className="city-chips">
            <button className={region === "" && city === "" ? "on" : ""} onClick={() => applyLocation("")}>{t(lang, "allCities")}</button>
            {visibleRegions.filter((item) => !isOnlinePlace(item.name)).map((item) => (
              <button key={item.name} className={region === item.name ? "on" : ""} onClick={() => applyLocation(item.name)}>
                {item.name} ({item.count})
              </button>
            ))}
          </div>
          {(region || visibleCities.length > 0) && (
            <div className={`city-chips city-row${region ? "" : " world-cities"}`}>
              {visibleCities.map((item) => (
                <button key={`${item.region}-${item.name}`} className={city === item.name && (!region || region === item.region) ? "on" : ""} onClick={() => applyLocation(item.region, item.name)}>
                  {item.name}{region ? "" : `, ${item.region}`} ({item.count})
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="market-layout">
          <details className="card filters" open={filtersOpen} onToggle={(event) => setFiltersOpen(event.currentTarget.open)}>
            <summary className="filters-summary">{t(lang, "search")}</summary>
            <div className="filters-body">
            <input className="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, "search")} />
            <div className="row">
              <Input inputMode="numeric" placeholder={t(lang, "min")} value={min} onChange={(e) => setMin(e.target.value)} />
              <Input inputMode="numeric" placeholder={t(lang, "max")} value={max} onChange={(e) => setMax(e.target.value)} />
            </div>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="new">{t(lang, "sortNew")}</option>
              <option value="price_asc">{t(lang, "sortLow")}</option>
              <option value="price_desc">{t(lang, "sortHigh")}</option>
            </select>
            <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} aria-label={t(lang, "filterGroup")}>
              <option value="">{t(lang, "filterGroup")}</option>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
            </div>
          </details>
          <div className="grid">
            {listings.length === 0 && (
              <div className="card pad stack">
                <p className="muted">{t(lang, "empty")}</p>
                <Button onClick={() => setTab("sell")}>{t(lang, "createFirstListing")}</Button>
                <Button variant="outline" onClick={() => setTab("communities")}>{t(lang, "createFirstGroup")}</Button>
              </div>
            )}
            {listings.map((listing) => (
              <button key={listing.id} className="card listing" onClick={() => openListing(listing.id)} style={{ textAlign: "left", padding: 0 }}>
                {listing.photoUrl && <img src={listing.photoUrl} alt="" />}
                <div className="body stack">
                  <span className="city-pill">{locationLabel(listing.region, listing.city, lang)}</span>
                  <h3>{titleOf(listing)}</h3>
                  {listing.featured && <span className="status">{t(lang, "featured")}</span>}
                  <span className="price">{sats(listing.priceSats, lang)}</span>
                  <span className="small muted">{formatFiat(listing.fiat)}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
        </>
      )}

      {tab === "communities" && (
        <section className="stack panel">
          <h2>{t(lang, "communities")}</h2>
          {groups.length === 0 && <p className="muted">{t(lang, "noGroups")}</p>}
          {groups.map((group) => (
            <article key={group.id} className="card pad stack">
              <strong>{group.countryFlag ? `${group.countryFlag} ` : ""}{group.name}</strong>
              <div className="flex flex-wrap items-center gap-1.5">
                {group.countryName ? <span className="city-pill">{group.countryFlag ?? "🌍"} {group.countryName}</span> : null}
                <span className="city-pill">{locationLabel(group.region, group.city, lang)}</span>
              </div>
              <p className="small">{group.description}</p>
              <span className="small muted">{group.memberCount} {t(lang, "members")} · {group.listingCount} {t(lang, "groupListings")}</span>
              <span className="status">{tierLabel(lang, group.creatorTier)}</span>
              <span className="small">{t(lang, "pqmBalance")}: {group.creatorPqm ?? 0} PQM</span>
              <div className="progress"><span style={{ width: `${group.creatorProgress ?? 0}%` }} /></div>
              <Button variant="outline" onClick={() => api<{ group: GroupCard; listings: Listing[]; posts: Array<{ id: string; body: string; author: string }> }>(`/api/groups/${group.id}`).then((data) => setOpenGroup({ ...data.group, listings: data.listings, posts: data.posts })).catch((err: Error) => setError(err.message))}>{t(lang, "openGroup")}</Button>
            </article>
          ))}
          <h3>{t(lang, "createGroup")}</h3>
          <label>{t(lang, "groupName")}<Input value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} /></label>
          <label>{t(lang, "groupDescription")}<Textarea value={groupForm.description} onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })} /></label>
          <label>{t(lang, "countryLabel")}
            <select
              value={groupForm.countryCode}
              onChange={(e) => {
                const chosen = COUNTRY_OPTIONS.find((c) => c.code === e.target.value) ?? COUNTRY_OPTIONS[0];
                setGroupForm({ ...groupForm, countryCode: chosen.code, countryName: chosen.name, countryFlag: chosen.flag });
              }}
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
              ))}
            </select>
          </label>
          <label>{t(lang, "region")}<Input value={groupForm.region} onChange={(e) => setGroupForm({ ...groupForm, region: e.target.value })} placeholder={t(lang, "regionPlaceholder")} /></label>
          <label>{t(lang, "city")}<Input value={groupForm.city} onChange={(e) => setGroupForm({ ...groupForm, city: e.target.value })} placeholder={t(lang, "cityPlaceholder")} /></label>
          <label>{t(lang, "telegramGroup")}<Input value={groupForm.telegramUrl} onChange={(e) => setGroupForm({ ...groupForm, telegramUrl: e.target.value })} placeholder="https://t.me/" /></label>
          <Button onClick={() => {
            if (!requireAccount()) return;
            setError("");
            if (groupForm.name.trim().length < 2) {
              setError("invalid_group_name");
              return;
            }
            if (!groupForm.region.trim() || !groupForm.city.trim() || isOnlinePlace(groupForm.region) || isOnlinePlace(groupForm.city)) {
              setError("location_required");
              return;
            }
            api("/api/groups", { method: "POST", body: JSON.stringify({
              name: groupForm.name.trim(),
              description: groupForm.description.trim(),
              region: groupForm.region.trim(),
              city: groupForm.city.trim(),
              telegramUrl: groupForm.telegramUrl.trim(),
              countryCode: groupForm.countryCode,
              countryName: groupForm.countryName,
              countryFlag: groupForm.countryFlag,
            }) }).then(() => {
              setNotice(t(lang, "groupCreated"));
              setGroupForm({ name: "", description: "", region: "", city: "", telegramUrl: "", countryCode: "DE", countryName: "Deutschland / Germany", countryFlag: "🇩🇪" });
              return Promise.all([refreshGroups(), refreshLocations(), refreshStats()]);
            }).catch((err: Error) => setError(err.message));
          }}>{t(lang, "createGroup")}</Button>
        </section>
      )}

      {tab === "ranking" && (
        <section className="stack panel">
          <h2>{t(lang, "leaderboard")}</h2>
          <p className="small muted">{t(lang, "leaderboardHint")}</p>
          <Tabs value={rankSubTab} onValueChange={(v) => setRankSubTab(v as "groups" | "volume" | "pqm")}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="groups">{t(lang, "rankTabGroups")}</TabsTrigger>
              <TabsTrigger value="volume">{t(lang, "rankTabUsers")}</TabsTrigger>
              <TabsTrigger value="pqm">{t(lang, "rankTabPqm")}</TabsTrigger>
            </TabsList>

            <TabsContent value="groups" className="stack">
              {topGroups.length === 0 && <p className="muted">{t(lang, "rankGroupsEmpty")}</p>}
              {topGroups.map((group) => (
                <Card key={group.id} className={`rank-card ${group.rank <= 3 ? `rank-${group.rank}` : ""}`}>
                  <CardContent className="stack pad">
                    <div className="meta">
                      <strong className="rank-badge">#{group.rank}</strong>
                      <span className="status">
                        {group.countryFlag ? `${group.countryFlag} ` : ""}
                        {group.countryName || group.region}
                      </span>
                    </div>
                    <strong>{group.name}</strong>
                    <span className="city-pill">{locationLabel(group.region, group.city, lang)}</span>
                    <span>
                      {t(lang, "rankVolume")}: <strong>{priceText(group.volumeSats, group.fiat, lang)}</strong>
                    </span>
                    <span className="small muted">
                      {t(lang, "rankOrders")}: {group.completedOrders} · {t(lang, "rankListings")}: {group.activeListings} · {t(lang, "rankMembers")}: {group.memberCount}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="volume" className="stack">
              {topUsers.length === 0 && <p className="muted">{t(lang, "rankUsersEmpty")}</p>}
              {topUsers.map((entry) => (
                <Card key={entry.id} className={`rank-card ${entry.rank <= 3 ? `rank-${entry.rank}` : ""}`}>
                  <CardContent className="stack pad">
                    <div className="meta">
                      <strong className="rank-badge">#{entry.rank}</strong>
                      <span className="status">{t(lang, "rankOrders")}: {entry.orderCount}</span>
                    </div>
                    <strong>{entry.displayName}{entry.username ? ` · @${entry.username}` : ""}</strong>
                    <span className="city-pill">{locationLabel(entry.region, entry.city, lang)}</span>
                    <span>
                      {t(lang, "rankVolume")}: <strong>{priceText(entry.volumeSats, entry.fiat, lang)}</strong>
                    </span>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="pqm" className="stack">
              <Alert><AlertDescription>{t(lang, "pqmComingSoon")}</AlertDescription></Alert>
              <Button variant="outline" onClick={() => refreshLeaderboard(true).then(() => user ? refreshProfile() : undefined).catch((err: Error) => setError(err.message))}>{t(lang, "refreshPqm")}</Button>
              {leaderMe && (
                <Card><CardContent className="stack pad">
                  <strong>{t(lang, "yourRank")}</strong>
                  {leaderMe.qualified ? (
                    <span className="status">#{leaderMe.rank} · {tierLabel(lang, leaderMe.tier)} · {leaderMe.total} PQM</span>
                  ) : (
                    <>
                      <span className="status">{t(lang, "unranked")}</span>
                      <span className="small">{t(lang, "pqmNeeded")}: {leaderMe.remaining} PQM</span>
                      <div className="progress"><span style={{ width: `${leaderMe.progress}%` }} /></div>
                    </>
                  )}
                  <span className="small">{t(lang, "pqmInternal")}: {leaderMe.internal} · {t(lang, "pqmSolana")}: {leaderMe.solana}</span>
                </CardContent></Card>
              )}
              {leaderEmpty && <p className="muted">{t(lang, "leaderboardEmpty")}</p>}
              {holders.map((holder) => (
                <Card key={holder.id} className={`rank-card ${holder.rank <= 3 ? `rank-${holder.rank}` : ""}`}><CardContent className="stack pad">
                  <div className="meta">
                    <strong className="rank-badge">#{holder.rank}</strong>
                    <span className="status">{tierLabel(lang, holder.tier)}{holder.topTen ? ` · ${t(lang, "topTen")}` : ""}</span>
                  </div>
                  <strong>{holder.displayName}{holder.username ? ` · @${holder.username}` : ""}</strong>
                  <span className="city-pill">{locationLabel(holder.region, holder.city, lang)}</span>
                  <span>{t(lang, "pqmTotal")}: {holder.total} PQM</span>
                  <span className="small muted">{t(lang, "pqmSolana")}: {holder.solana} · {t(lang, "pqmInternal")}: {holder.internal}</span>
                </CardContent></Card>
              ))}
            </TabsContent>
          </Tabs>
        </section>
      )}

      {tab === "mint" && (
        <section className="stack panel">
          <h2>{t(lang, "mintTitle")}</h2>
          <div className="card pad stack">
            <strong>{t(lang, "mintConnected")}</strong>
            <span className="small">{t(lang, "mintManual")}</span>
            <span className="small">{t(lang, "mintKeyset")}: {String(mintStatus?.keysetId ?? "—")}</span>
            <span className="small">{t(lang, "mintNuts")}: {Array.isArray(mintStatus?.nuts) ? (mintStatus?.nuts as string[]).join(", ") : "NUT-00 … NUT-07"}</span>
            <span className="small">{t(lang, "platformFee")}: {String(mintStatus?.feeAddress ?? "sidewestbacker@bey.cash")}</span>
            <span className="small muted">{t(lang, "feeLedger")}: {priceText(Number(mintStatus?.feeTotalSats ?? 0), previewFiat(Number(mintStatus?.feeTotalSats ?? 0)) ?? undefined, lang)}</span>
          </div>
          {user && (
            <div className="card pad stack">
              <p className="small muted">{t(lang, "mintPayHint")}</p>
              <label>{t(lang, "mintAmount")}<Input inputMode="numeric" value={mintAmount} onChange={(e) => setMintAmount(e.target.value)} /></label>
              <p className="small">{priceText(Number(mintAmount) || 0, previewFiat(Number(mintAmount) || 0) ?? undefined, lang)}</p>
              <Button onClick={() => {
                if (!requireAccount()) return;
                api<{ quote: string; amount: number; state: string; fiat?: Fiat; payment?: PayQuote; feeAddress?: string }>("/api/mint/quotes", { method: "POST", body: JSON.stringify({ amount: Number(mintAmount) }) })
                  .then((quote) => { setMintQuote(quote); setIssuedCashu(""); return refreshMintQuotes(); })
                  .catch((err: Error) => setError(err.message));
              }}>{t(lang, "createMintQuote")}</Button>
              {mintQuote && (
                <>
                  <div className="qr-card">
                    {mintQr ? <img src={mintQr} alt="Mint payment QR" /> : <span>QR</span>}
                    <strong>{mintQuote.feeAddress ?? "sidewestbacker@bey.cash"}</strong>
                  </div>
                  <p className="mono">{mintQuote.payment?.address ?? mintQuote.feeAddress ?? "sidewestbacker@bey.cash"}</p>
                  <p className="small">{priceText(mintQuote.amount, mintQuote.fiat, lang)}</p>
                  <Button variant="outline" onClick={() => copyToClipboard(mintQuote.payment?.address ?? mintQuote.feeAddress ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyHandle")}</Button>
                  <Button variant="outline" onClick={() => copyToClipboard(mintQuote.payment?.copy ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
                  <label>{t(lang, "mintReference")}<Input value={mintReference} onChange={(e) => setMintReference(e.target.value)} /></label>
                  <Button onClick={() => api(`/api/mint/quotes/${mintQuote.quote}`, { method: "POST", body: JSON.stringify({ reference: mintReference }) }).then(() => refreshMintQuotes()).then(() => setNotice(t(lang, "paymentSent"))).catch((err: Error) => setError(err.message))}>{t(lang, "submitMintPayment")}</Button>
                  <Button variant="outline" onClick={() => api<{ state: string; paid: boolean }>(`/api/mint/quotes/${mintQuote.quote}`).then(async (state) => {
                    setMintQuote({ ...mintQuote, state: state.state });
                    if (!state.paid) throw new Error("quote_unpaid");
                    const { mintCashuToken } = await import("@/lib/cashu-wallet");
                    const token = await mintCashuToken(window.location.origin, mintQuote.quote, mintQuote.amount);
                    setIssuedCashu(token);
                    setNotice(t(lang, "cashuIssued"));
                    await refreshMintQuotes();
                  }).catch((err: Error) => setError(err.message))}>{t(lang, "issueCashu")}</Button>
                </>
              )}
              {issuedCashu && <p className="mono">{issuedCashu}</p>}
              {mintQuotes.map((quote) => (
                <div key={quote.id} className="meta">
                  <span>{quote.id}</span>
                  <span>{priceText(quote.amount, quote.fiat, lang)} · {quote.state}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "faq" && <FaqPanel lang={lang} />}

      {tab === "admin" && isAdmin && <AdminPanel lang={lang} staff={staff} onNotice={setNotice} onError={setError} />}

      {tab === "sell" && !user && (
        <section className="stack panel">
          <h2>{t(lang, "sell")}</h2>
          <p className="muted">{t(lang, "sellLoginHint")}</p>
          <Button onClick={() => setAccountOpen(true)}>{t(lang, "createAccount")}</Button>
        </section>
      )}

      {tab === "sell" && user && (
        <section className="stack panel">
          <h2>{editingId ? t(lang, "edit") : t(lang, "sell")}</h2>
          <label>{t(lang, "productTitle")}<Input value={form.titlePl} onChange={(e) => setForm({ ...form, titlePl: e.target.value, titleEn: e.target.value })} /></label>
          <label>{t(lang, "productDescription")}<Textarea value={form.descriptionPl} onChange={(e) => setForm({ ...form, descriptionPl: e.target.value, descriptionEn: e.target.value })} /></label>
          <MeetupMapPicker
            lang={lang}
            value={{ lat: form.meetupLat, lng: form.meetupLng, label: form.meetupLabel }}
            onChange={(next) => setForm({ ...form, meetupLat: next.lat, meetupLng: next.lng, meetupLabel: next.label })}
          />
          <label>{t(lang, "priceCurrency")}
            <select className="field" value={priceUnit} onChange={(e) => {
              const next = e.target.value as "sats" | "PLN" | "EUR" | "USD";
              const currentSats = satsFromPriceInput(priceUnit, priceInput);
              setPriceUnit(next);
              if (next === "sats") setPriceInput(String(currentSats || ""));
              else if (rates && currentSats > 0) {
                const fiat = previewFiat(currentSats);
                const shown = next === "PLN" ? fiat?.pln : next === "EUR" ? fiat?.eur : fiat?.usd;
                setPriceInput(shown ? String(shown) : "");
              }
            }}>
              <option value="sats">sats</option>
              <option value="PLN">PLN</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </select>
          </label>
          <label>{t(lang, "priceSats")}<Input inputMode="decimal" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} /></label>
          <p className="small muted">{t(lang, "pricePreview")}: {priceText(satsFromPriceInput(priceUnit, priceInput), previewFiat(satsFromPriceInput(priceUnit, priceInput)) ?? undefined, lang)}</p>
          <label>{t(lang, "region")}
            <Input list="region-options" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder={t(lang, "regionPlaceholder")} />
          </label>
          <datalist id="region-options">{regionChoices.filter((name) => !isOnlinePlace(name)).map((name) => <option key={name} value={name} />)}</datalist>
          <label>{t(lang, "city")}
            <Input list="city-options" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={t(lang, "cityPlaceholder")} />
          </label>
          <datalist id="city-options">{cityChoices.map((item) => <option key={`${item.region}-${item.name}`} value={item.name} />)}</datalist>
          <p className="small muted">{t(lang, "cityHint")}</p>
          <label>{t(lang, "attachGroup")}
            <select value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })}>
              <option value="">{t(lang, "noGroup")}</option>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>
          <label>{t(lang, "photo")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onPhoto(e.target.files?.[0]).catch((err: Error) => setError(err.message))} /></label>
          <label>{t(lang, "photoUrl")}<Input value={form.photoUrl.startsWith("data:") ? "" : form.photoUrl} onChange={(e) => setForm({ ...form, photoUrl: e.target.value })} placeholder="https://" /></label>
          <label>{t(lang, "pickupNote")}<Input value={form.shipping} onChange={(e) => setForm({ ...form, shipping: e.target.value })} placeholder={t(lang, "pickupPlaceholder")} /></label>
          <h3>{t(lang, "paymentAddresses")}</h3>
          <p className="small muted">{t(lang, "paymentAddressesHint")}</p>
          <label>{t(lang, "beyWalletAddress")}<Input value={form.lightningAddress} onChange={(e) => setForm({ ...form, lightningAddress: e.target.value })} placeholder="name@bey.cash" required /></label>
          <p className="small muted">{t(lang, "paymentDestinationHint")}</p>
          <label>{t(lang, "lightningPay")}<Input value={form.lightningPay} onChange={(e) => setForm({ ...form, lightningPay: e.target.value })} placeholder="npub1…@npub.cash" required /></label>
          <p className="small muted">{t(lang, "lightningPayHint")}</p>
          <label className="check"><input type="checkbox" checked={saveAddressesToProfile} onChange={(e) => setSaveAddressesToProfile(e.target.checked)} />{t(lang, "saveAddressesToProfile")}</label>
          <label>BOLT11 / payment URI<Input value={form.paymentUri} onChange={(e) => setForm({ ...form, paymentUri: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={form.autoPost} onChange={(e) => setForm({ ...form, autoPost: e.target.checked })} />{t(lang, "autoPost")}</label>
          <Button onClick={() => saveListing().catch((err: Error) => setError(err.message))}>{editingId ? t(lang, "save") : t(lang, "publish")}</Button>

          <h3>{t(lang, "myListings")}</h3>
          {mine.map((listing) => (
            <div key={listing.id} className="card pad stack">
              <strong>{titleOf(listing)}</strong>
              <span className="city-pill">{locationLabel(listing.region, listing.city, lang)}</span>
              <span className="muted">{listingStatusLabel(lang, listing.status)} · {priceText(listing.priceSats, listing.fiat, lang)}</span>
              <div className="row">
                <Button variant="outline" onClick={() => {
                  setEditingId(listing.id);
                  setPriceUnit("sats");
                  setPriceInput(String(listing.priceSats));
                  setForm({
                    ...emptyForm,
                    titlePl: listing.titlePl,
                    titleEn: listing.titleEn,
                    descriptionPl: listing.descriptionPl,
                    descriptionEn: listing.descriptionEn,
                    priceSats: String(listing.priceSats),
                    photoUrl: listing.photoUrl ?? "",
                    region: isOnlinePlace(listing.region) ? "" : listing.region ?? "",
                    city: isOnlinePlace(listing.city) ? "" : listing.city ?? "",
                    shipping: listing.shipping ?? "",
                    lightningAddress: listing.lightningAddress ?? "",
                    lightningPay: listing.lightningPay ?? "",
                    groupId: listing.groupId ?? "",
                  });
                }}>{t(lang, "edit")}</Button>
                <Button variant="outline" onClick={() => api(`/api/listings/${listing.id}`, { method: "PATCH", body: JSON.stringify({ status: listing.status === "paused" ? "active" : "paused" }) }).then(() => Promise.all([refreshMine(), refreshListings(), refreshStats()]))}>{listing.status === "paused" ? t(lang, "resume") : t(lang, "pause")}</Button>
              </div>
              <Button variant="destructive" onClick={() => api(`/api/listings/${listing.id}`, { method: "DELETE" }).then(() => Promise.all([refreshMine(), refreshListings(), refreshStats()]))}>{t(lang, "remove")}</Button>
            </div>
          ))}
        </section>
      )}

      {tab === "orders" && (
        <section className="stack panel">
          <h2>{t(lang, "orders")}</h2>
          {orders.length === 0 && <p className="muted">{t(lang, "noOrders")}</p>}
          {orders.map((order) => (
            <Card key={order.id}><CardContent className="stack pad">
              <div className="meta"><span>{order.id}</span><Badge>{t(lang, "escrowBadge")} · {statusLabel(lang, order.escrow?.state ?? order.status)}</Badge></div>
              <strong>{titleOf(order.listing)}</strong>
              <span className="price">{priceText(order.priceSats, order.fiat, lang)}</span>
              <span className="small muted">{t(lang, "sellerShare")}: {priceText(order.split?.sellerSats ?? order.escrow?.sellerSats ?? 0, order.split?.sellerFiat, lang)}{order.split?.sellerSol ? ` · ${order.split.sellerSol} SOL` : ""}</span>
              <span className="small muted">{t(lang, "platformFee")}: {priceText(order.split?.feeSats ?? order.escrow?.feeSats ?? 0, order.split?.feeFiat, lang)}{order.split?.feeSol ? ` · ${order.split.feeSol} SOL` : ""}</span>
              <span className="small muted">{t(lang, "devFund")}: {priceText(order.split?.devSats ?? order.escrow?.devSats ?? 0, order.split?.devFiat, lang)}{order.split?.devSol ? ` · ${order.split.devSol} SOL` : ""}</span>
              <span className="small muted">{t(lang, "ownerTotal")}: {priceText((order.split?.feeSats ?? order.escrow?.feeSats ?? 0) + (order.split?.devSats ?? order.escrow?.devSats ?? 0), order.split?.ownerFiat, lang)}{order.split?.ownerSol ? ` · ${order.split.ownerSol} SOL` : ""}</span>
              <span className="muted">{order.role === "buyer" ? order.seller.name : order.buyer.name}</span>
              <div className="faq-flow" aria-label={t(lang, "escrowStepper")}>
                {["awaiting_funding", "payment_submitted", "funded_locked", "delivered", "released"].map((step, index) => (
                  <Badge key={step} variant={(order.escrow?.state ?? order.status) === step ? "success" : "outline"}>{index + 1}. {statusLabel(lang, step)}</Badge>
                ))}
              </div>
              {order.escrow?.autoReleaseAt && <span className="small">{t(lang, "autoRelease")}: {new Date(order.escrow.autoReleaseAt).toLocaleString()}</span>}
              {(order.timeline ?? []).map((event, index) => (
                <span key={index} className="small muted">{event.action === "admin_note" ? `${t(lang, "adminNotesVisible")}: ` : ""}{event.action} · {event.to_state}{event.detail ? ` · ${event.detail}` : ""}</span>
              ))}
              {order.role === "buyer" && (order.status === "awaiting_funding" || order.status === "awaiting_payment" || order.status === "payment_submitted") && <Button onClick={() => openCheckout(order.id).catch((err: Error) => setError(err.message))}>{t(lang, "payScreen")}</Button>}
              {order.role === "seller" && order.status === "payment_submitted" && (
                <div className="card pad stack" style={{ borderColor: "var(--warning, #d97706)" }}>
                  <p className="small" style={{ color: "var(--warning, #d97706)" }}>{t(lang, "manualProofUnverified")}</p>
                  <label className="check small">
                    <input
                      type="checkbox"
                      checked={Boolean(manualConfirmChecks[order.id])}
                      onChange={(e) => setManualConfirmChecks((prev) => ({ ...prev, [order.id]: e.target.checked }))}
                    />
                    {t(lang, "manualProofChecklist")}
                  </label>
                  <Button
                    disabled={!manualConfirmChecks[order.id]}
                    onClick={() => orderAction(order.id, "confirm_manual_payment", { confirmedReceiptInWallet: Boolean(manualConfirmChecks[order.id]) }).catch((err: Error) => setError(err.message))}
                  >
                    {t(lang, "confirmPaymentReceived")}
                  </Button>
                </div>
              )}
              {order.role === "seller" && (order.status === "funded_locked" || order.status === "paid_pending") && <Button onClick={() => orderAction(order.id, "deliver")}>{t(lang, "markDelivered")}</Button>}
              {order.role === "buyer" && order.status === "delivered" && <Button onClick={() => orderAction(order.id, "release")}>{t(lang, "releaseEscrow")}</Button>}
              {order.role === "buyer" && (order.status === "awaiting_funding" || order.status === "awaiting_payment" || order.status === "payment_submitted") && <Button variant="outline" onClick={() => orderAction(order.id, "cancel")}>{t(lang, "cancel")}</Button>}
              {(order.status === "funded_locked" || order.status === "delivered") && (
                <>
                  <Input value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder={t(lang, "disputeReason")} />
                  <Button variant="outline" onClick={() => orderAction(order.id, "dispute", { reason: disputeReason })}>{t(lang, "dispute")}</Button>
                </>
              )}
              {order.escrow?.payoutStatus === "auto_settled" && (
                <p className="small muted">{order.escrow.fundingMethod === "solana" ? t(lang, "escrowOnChainSettled") : t(lang, "cashuAutoCredit")}</p>
              )}
              {(order.escrow?.fundingSolscan || order.escrow?.payoutSolscan || order.escrow?.refundSolscan) && (
                <div className="flex flex-wrap gap-2">
                  {order.escrow?.fundingSolscan && <a className="group-badge" href={order.escrow.fundingSolscan} target="_blank" rel="noreferrer">{t(lang, "solscanLink")} · Escrow</a>}
                  {order.escrow?.payoutSolscan && <a className="group-badge" href={order.escrow.payoutSolscan} target="_blank" rel="noreferrer">{t(lang, "solscanLink")} · {t(lang, "releaseOnChain")}</a>}
                  {order.escrow?.refundSolscan && <a className="group-badge" href={order.escrow.refundSolscan} target="_blank" rel="noreferrer">{t(lang, "solscanLink")} · {t(lang, "refundOnChain")}</a>}
                </div>
              )}
              {order.escrow?.payoutError && <p className="small">{order.escrow.payoutError}</p>}
              {order.escrow?.payoutStatus === "claimable" && (
                <>
                  <p className="small muted">{t(lang, "claimHint")}</p>
                  <Textarea value={claimOutputs} onChange={(e) => setClaimOutputs(e.target.value)} />
                  <Button variant="outline" onClick={() => api(`/api/orders/${order.id}/claim`, { method: "POST", body: JSON.stringify({ outputs: JSON.parse(claimOutputs) }) }).then(() => refreshOrders()).catch((err: Error) => setError(err.message))}>{t(lang, "claimPayout")}</Button>
                </>
              )}
              {order.role === "buyer" && (order.status === "released" || order.status === "completed") && !order.reviewRating && (
                <Button variant="outline" onClick={() => orderAction(order.id, "review", { rating: 5, comment: t(lang, "reviewComment") })}>{t(lang, "review")} ★5</Button>
              )}
            </CardContent></Card>
          ))}
        </section>
      )}

      {tab === "profile" && !user && (
        <section className="stack panel">
          <h2>{t(lang, "profile")}</h2>
          <p className="muted">{t(lang, "needAccountProfile")}</p>
          <div className="stack">
            <span className="small muted">{t(lang, "language")}</span>
            {languageSwitch}
          </div>
          <Button onClick={() => setAccountOpen(true)}>{t(lang, "createAccount")}</Button>
          <div className="card pad stack">
            <h3>{t(lang, "adminPanel")}</h3>
            <p className="small muted">{t(lang, "adminHint")}</p>
            <Button onClick={() => setNotice(t(lang, "adminCodeViaBot"))}>{t(lang, "sendLoginCode")}</Button>
            <label>{t(lang, "loginCode")}<Input type="password" autoComplete="one-time-code" value={adminCode} onChange={(e) => setAdminCode(e.target.value)} /></label>
            <Button variant="outline" onClick={() => api("/api/admin/login", { method: "POST", body: JSON.stringify({ action: "verify_otp", code: adminCode }) }).then(() => { setAdminCode(""); setIsAdmin(true); setTab("admin"); setNotice(t(lang, "adminUnlocked")); }).catch((err: Error) => setError(err.message))}>{t(lang, "unlockAdmin")}</Button>
          </div>
        </section>
      )}

      {tab === "profile" && user && (
        <section className="stack panel">
          <h2>{t(lang, "profile")}</h2>
          <div className="card pad stack">
            <strong>{user.displayName}</strong>
            <span className="muted">{user.username ? `@${user.username}` : user.kind}</span>
            <span>{t(lang, "sales")}: {stats.sales} · {stats.rating ?? "—"} ★ ({stats.reviews})</span>
            <span className="status">{tierLabel(lang, pqm?.tier)}{pqm?.qualified ? ` · ${t(lang, "qualifiedHolder")}` : ""}</span>
            <span className="small">{t(lang, "pqmBalance")}: {pqm?.balance ?? 0} PQM</span>
            <span className="small muted">{t(lang, "pqmInternal")}: {pqm?.internal ?? 0} · {t(lang, "pqmSolana")}: {pqm?.solana ?? 0}</span>
            <span className="small muted">{t(lang, "pqmComingSoon")}</span>
            {!pqm?.qualified && (
              <>
                <div className="progress"><span style={{ width: `${pqm?.progress ?? 0}%` }} /></div>
                <span className="small muted">{t(lang, "pqmProgress")}: {pqm?.progress ?? 0}% {t(lang, "pqmToFounder")}</span>
                <span className="small muted">{t(lang, "pqmNeeded")}: {pqm?.remaining ?? 100000} PQM</span>
              </>
            )}
            {pqm?.qualified && pqm.nextTier && <span className="small muted">{tierLabel(lang, pqm.nextTier)} · {pqm.balance} / {pqm.nextMin} PQM</span>}
            <Button variant="outline" onClick={() => api("/api/pqm").then(() => Promise.all([refreshProfile(), refreshLeaderboard()])).catch((err: Error) => setError(err.message))}>{t(lang, "refreshPqm")}</Button>
            {walletFrozen && <p className="small muted">{t(lang, "frozenHint")}</p>}
          </div>
          <div className="stack">
            <span className="small muted">{t(lang, "language")}</span>
            {languageSwitch}
          </div>
          <label>{t(lang, "name")}<Input value={profileForm.displayName} onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })} /></label>
          <label>{t(lang, "region")}
            <Input list="profile-region-options" value={profileForm.defaultRegion} onChange={(e) => setProfileForm({ ...profileForm, defaultRegion: e.target.value })} placeholder={t(lang, "profileRegionPlaceholder")} />
          </label>
          <datalist id="profile-region-options">{regionChoices.filter((name) => !isOnlinePlace(name)).map((name) => <option key={name} value={name} />)}</datalist>
          <label>{t(lang, "defaultCity")}
            <Input list="profile-city-options" value={profileForm.defaultCity} onChange={(e) => setProfileForm({ ...profileForm, defaultCity: e.target.value })} placeholder={t(lang, "profileCityPlaceholder")} />
          </label>
          <datalist id="profile-city-options">{cities.filter((item) => !profileForm.defaultRegion || item.region.toLocaleLowerCase("pl-PL") === profileForm.defaultRegion.toLocaleLowerCase("pl-PL")).map((item) => <option key={`${item.region}-${item.name}`} value={item.name} />)}</datalist>
          <p className="small muted">{t(lang, "cityHint")}</p>
          {user.defaultCity && !isOnlinePlace(user.defaultCity) && (
            <Button variant="outline" onClick={() => { applyLocation(user.defaultRegion ?? "", user.defaultCity ?? ""); setNotice(""); setTab("market"); }}>
              {t(lang, "myCity")}: {`${user.defaultCity}, ${user.defaultRegion}`}
            </Button>
          )}
          <div className="card pad stack payment-addresses">
            <h3>{t(lang, "paymentAddresses")}</h3>
            <p className="small muted">{t(lang, "paymentAddressesHint")}</p>
            <label>{t(lang, "beyWalletAddress")}<Input value={profileForm.lightningAddress} onChange={(e) => setProfileForm({ ...profileForm, lightningAddress: e.target.value })} placeholder="name@bey.cash" required /></label>
            <p className="small muted">{t(lang, "paymentDestinationHint")}</p>
            <label>{t(lang, "lightningPay")}<Input value={profileForm.lightningPay} onChange={(e) => setProfileForm({ ...profileForm, lightningPay: e.target.value })} placeholder="npub1…@npub.cash" required /></label>
            <p className="small muted">{t(lang, "lightningPayHint")}</p>
            <Button onClick={() => {
              if (!profileForm.lightningAddress.trim() || !profileForm.lightningPay.trim()) { setError("payment_addresses_required"); return; }
              api("/api/profile", { method: "PATCH", body: JSON.stringify({ ...profileForm, language: lang }) }).then(() => Promise.all([refreshProfile(), refreshLocations()])).then(() => setNotice(t(lang, "profileSaved"))).catch((err: Error) => setError(err.message));
            }}>{t(lang, "savePaymentAddresses")}</Button>
          </div>
          <label>{t(lang, "unverifiedPayment")} · NIP-05<Input value={profileForm.nostrNip05} onChange={(e) => setProfileForm({ ...profileForm, nostrNip05: e.target.value })} /></label>
          <label>{t(lang, "xmrAddressLabel")}<Input value={profileForm.xmrAddress} onChange={(e) => setProfileForm({ ...profileForm, xmrAddress: e.target.value })} placeholder={t(lang, "xmrAddressPlaceholder")} /></label>
          <label>{t(lang, "btcAddressLabel")}<Input value={profileForm.btcAddress} onChange={(e) => setProfileForm({ ...profileForm, btcAddress: e.target.value })} placeholder={t(lang, "btcAddressPlaceholder")} /></label>
          <Button onClick={() => api("/api/profile", { method: "PATCH", body: JSON.stringify({ ...profileForm, language: lang }) }).then(() => Promise.all([refreshProfile(), refreshLocations()])).then(() => setNotice(t(lang, "profileSaved"))).catch((err: Error) => setError(err.message))}>{t(lang, "save")}</Button>

          <ConnectedWalletPanel
            lang={lang}
            marketplaceSolanaAddress={wallet?.solanaAddress}
            xmrAddress={user.xmrAddress}
            btcAddress={user.btcAddress}
            cakeWalletAddress={user.cakeWalletAddress}
            cakeWalletChain={user.cakeWalletChain}
            rates={rates}
            onNotice={setNotice}
            onError={setError}
          />

          <div className="card pad stack">
            <h3>{t(lang, "wallet")}</h3>
            <p className="small muted">{t(lang, "walletHint")}</p>
            {wallet?.encryption === "local-dev" && (
              <p className="small muted">{t(lang, "walletLocal")}</p>
            )}
            <p className="small">{t(lang, "preferredNetwork")}: Solana</p>
            <div className="qr-card">
              {walletQr ? <img src={walletQr} alt="Deposit QR" /> : <span>QR</span>}
              <strong>solana:</strong>
            </div>
            <p className="mono">{wallet?.solanaAddress}</p>
            <p className="small">{t(lang, "solBalance")}: {wallet?.solBalance || "—"} SOL</p>
            <p className="small">{t(lang, "pqmSolana")}: {wallet?.pqmSolana ?? 0} PQM</p>
            <p className="small muted">{t(lang, "pqmComingSoon")}</p>
            <Button variant="outline" onClick={() => copyToClipboard(wallet?.solanaAddress ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
            <Button onClick={() => refreshWallet(true).catch((err: Error) => setError(err.message))}>{t(lang, "refreshWallet")}</Button>
            <h3>{t(lang, "orderHistory")}</h3>
            {walletHistory.length === 0 && <p className="small muted">{t(lang, "noTransactions")}</p>}
            {walletHistory.map((item) => (
              <div key={item.id} className="meta">
                <span>{lang === "pl" ? item.titlePl : item.titleEn}</span>
                <span>{priceText(item.priceSats, item.fiat, lang)}</span>
              </div>
            ))}
          </div>

          {!isAdmin && (
            <div className="card pad stack">
              <h3>{t(lang, "adminPanel")}</h3>
              <p className="small muted">{t(lang, "adminHint")}</p>
              <Button onClick={() => setNotice(t(lang, "adminCodeViaBot"))}>{t(lang, "sendLoginCode")}</Button>
              <label>{t(lang, "loginCode")}<Input type="password" autoComplete="one-time-code" value={adminCode} onChange={(e) => setAdminCode(e.target.value)} /></label>
              <Button variant="outline" onClick={() => api("/api/admin/login", { method: "POST", body: JSON.stringify({ action: "verify_otp", code: adminCode }) }).then(() => api<{ staff?: { role: string; superAdmin: boolean; permissions: Record<string, boolean> } | null }>("/api/session")).then((session) => { setAdminCode(""); setStaff(session.staff ?? { role: "super_admin", superAdmin: true, permissions: {} }); setIsAdmin(true); setTab("admin"); setNotice(t(lang, "adminUnlocked")); }).catch((err: Error) => setError(err.message))}>{t(lang, "unlockAdmin")}</Button>
            </div>
          )}
          {isAdmin && <Button onClick={() => setTab("admin")}>{t(lang, "adminPanel")}</Button>}

          <div className="card pad stack">
            <h3>{t(lang, "botPanel")}</h3>
            <p className="small muted">@PQMarketBot · @postquantum_marketplace · {String(bot?.chatId ?? "-1000000000000")}</p>
            <p className="small">{t(lang, "botToken")}: {bot?.botConfigured ? t(lang, "configured") : t(lang, "missingSample")}</p>
            <p className="small">{t(lang, "webhookSecret")}: {bot?.webhookSecretConfigured ? t(lang, "configured") : t(lang, "missing")}</p>
            <p className="small mono">{t(lang, "webhook")}: {String((bot?.webhook as { url?: string } | null)?.url || t(lang, "notRegistered"))}</p>
            <p className="small muted">{t(lang, "botAdminHint")}</p>
            <Button variant="outline" onClick={() => setup("webhook")}>{t(lang, "setupWebhook")}</Button>
            <Button variant="outline" onClick={() => setup("menu")}>{t(lang, "setupMenu")}</Button>
            <Button onClick={() => setup("pin-launcher")}>{t(lang, "pinMarketplace")}</Button>
            <Button variant="outline" onClick={() => setup("test-post")}>{t(lang, "testPost")}</Button>
          </div>
        </section>
      )}

      {(accountOpen || (needsAccount && accountOpen)) && (
        <div className="modal" onClick={() => setAccountOpen(false)}>
          <div className="sheet stack" onClick={(e) => e.stopPropagation()}>
            <h2>{t(lang, "customerAccount")}</h2>
            <Tabs defaultValue="telegram">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="telegram">{t(lang, "loginTabTelegram")}</TabsTrigger>
                <TabsTrigger value="cake">{t(lang, "loginTabCake")}</TabsTrigger>
              </TabsList>
              <TabsContent value="telegram" className="stack">
                <p className="small muted">{t(lang, "accountHint")}</p>
                <Button onClick={() => startBotLogin().catch((err: Error) => setLoginError(err.message === "bot_token_missing" ? t(lang, "botTokenMissing") : err.message === "rate_limited" ? t(lang, "rateLimited") : err.message))}>{t(lang, "createAccountWallet")}</Button>
                {loginWait && <p className="small">{t(lang, "telegramLoginWait")}</p>}
                {loginError && <p className="error">{errorLabel(lang, loginError)}</p>}
                <p className="small muted">{t(lang, "telegramWidgetHint")}</p>
                <div ref={widgetHost} hidden={!widgetReady} />
              </TabsContent>
              <TabsContent value="cake" className="stack">
                <CakeLoginPanel
                  lang={lang}
                  onNotice={setNotice}
                  onSuccess={async () => {
                    setAccountOpen(false);
                    setLoginWait(false);
                    setLoginError("");
                    setNeedsAccount(false);
                    await Promise.all([refreshProfile(), refreshWallet(true), refreshOrders(), refreshMine(), refreshStats()]);
                  }}
                />
              </TabsContent>
            </Tabs>
            <Button variant="outline" onClick={() => { setAccountOpen(false); setLoginWait(false); setLoginError(""); }}>{t(lang, "close")}</Button>
          </div>
        </div>
      )}

      {selected && (
        <div className="modal" onClick={() => setSelected(null)}>
          <div className="sheet stack" onClick={(e) => e.stopPropagation()}>
            {selected.photoUrl && <img className="hero" src={selected.photoUrl} alt="" />}
            <h2>{titleOf(selected)}</h2>
            <span className="city-pill">{locationLabel(selected.region, selected.city, lang)}</span>
            {selected.groupName && <span className="small">{selected.groupName}</span>}
            <div className="price">{priceText(selected.priceSats, selected.fiat, lang)}</div>
            <p className="small muted">{t(lang, "reference")}</p>
            <p>{descOf(selected)}</p>
            {selected.shipping && <p className="small">{t(lang, "pickupNote")}: {selected.shipping}</p>}
            {selected.meetupLat != null && selected.meetupLng != null && (
              <MeetupMapPreview lang={lang} lat={selected.meetupLat} lng={selected.meetupLng} label={selected.meetupLabel} />
            )}
            <p className="small">{t(lang, "seller")}: {selected.seller.name} {selected.seller.rating ? `· ${selected.seller.rating} ★` : ""}</p>
            <span className="status">{tierLabel(lang, selected.seller.tier)}</span>
            <span className="small">{t(lang, "pqmBalance")}: {selected.seller.pqm ?? 0} PQM</span>
            <div className="progress"><span style={{ width: `${selected.seller.progress ?? 0}%` }} /></div>
            {selected.lightningAddress && <p className="small mono">{t(lang, "unverifiedPayment")}: {selected.lightningAddress}</p>}
            <Button onClick={() => buy(selected).catch((err: Error) => setError(err.message))}>{t(lang, "buy")}</Button>
            {selected.seller.username && <a className="ghost" style={{ textAlign: "center", textDecoration: "none" }} href={`https://t.me/${selected.seller.username}`} target="_blank" rel="noreferrer">{t(lang, "message")}</a>}
            <Button variant="outline" onClick={() => setSelected(null)}>{t(lang, "close")}</Button>
          </div>
        </div>
      )}

      {openGroup && (
        <div className="modal" onClick={() => setOpenGroup(null)}>
          <div className="sheet stack" onClick={(e) => e.stopPropagation()}>
            <h2>{openGroup.name}</h2>
            <span className="city-pill">{locationLabel(openGroup.region, openGroup.city, lang)}</span>
            <p>{openGroup.description}</p>
            {openGroup.telegramUrl && <a href={openGroup.telegramUrl} target="_blank" rel="noreferrer">{openGroup.telegramUrl}</a>}
            <Button onClick={() => {
              if (!requireAccount()) return;
              api(`/api/groups/${openGroup.id}/membership`, { method: "POST", body: JSON.stringify({ action: openGroup.joined ? "leave" : "join" }) }).then(() => api<{ group: GroupCard; listings: Listing[]; posts: Array<{ id: string; body: string; author: string }> }>(`/api/groups/${openGroup.id}`)).then((data) => setOpenGroup({ ...data.group, listings: data.listings, posts: data.posts })).catch((err: Error) => setError(err.message));
            }}>{openGroup.joined ? t(lang, "leave") : t(lang, "join")}</Button>
            <h3>{t(lang, "posts")}</h3>
            {(openGroup.posts ?? []).map((post) => <p key={post.id} className="small"><strong>{post.author}</strong> {post.body}</p>)}
            <Textarea value={postBody} onChange={(e) => setPostBody(e.target.value)} placeholder={t(lang, "postPlaceholder")} />
            <Button variant="outline" onClick={() => {
              if (!requireAccount()) return;
              api(`/api/groups/${openGroup.id}/posts`, { method: "POST", body: JSON.stringify({ body: postBody }) }).then(() => api<{ group: GroupCard; listings: Listing[]; posts: Array<{ id: string; body: string; author: string }> }>(`/api/groups/${openGroup.id}`)).then((data) => { setPostBody(""); setOpenGroup({ ...data.group, listings: data.listings, posts: data.posts }); }).catch((err: Error) => setError(err.message));
            }}>{t(lang, "sendPost")}</Button>
            {(openGroup.listings ?? []).map((listing) => (
              <Button key={listing.id} variant="outline" onClick={() => { setOpenGroup(null); openListing(listing.id).catch((err: Error) => setError(err.message)); }}>{titleOf(listing)}</Button>
            ))}
            <Button variant="outline" onClick={() => setOpenGroup(null)}>{t(lang, "close")}</Button>
          </div>
        </div>
      )}

      {checkout && (
        <div className="modal">
          <div className="sheet stack">
            <h2>{t(lang, "payScreen")}</h2>
            <div className="meta"><span>{checkout.orderId}</span><span>{countdown}</span></div>
            <div className="price">{priceText(checkout.priceSats, checkout.fiat, lang)}</div>
            <p className="small">{t(lang, "sellerShare")}: {priceText(checkout.sellerSats ?? 0, checkout.sellerFiat, lang)}{checkout.solana.amount ? ` · ${checkout.solana.amount} SOL` : ""}</p>
            <p className="small">{t(lang, "platformFee")}: {priceText(checkout.feeSats ?? 0, checkout.feeFiat, lang)}{checkout.solana.feeSol ? ` · ${checkout.solana.feeSol} SOL` : ""} → {checkout.feeAddress ?? "sidewestbacker@bey.cash"}</p>
            <p className="small">{t(lang, "devFund")}: {priceText(checkout.devSats ?? 0, checkout.devFiat, lang)}{checkout.solana.devSol ? ` · ${checkout.solana.devSol} SOL` : ""} → {checkout.feeAddress ?? "sidewestbacker@bey.cash"}</p>
            <p className="small">{t(lang, "ownerTotal")}: {priceText(checkout.ownerSats ?? ((checkout.feeSats ?? 0) + (checkout.devSats ?? 0)), checkout.ownerFiat, lang)}{checkout.solana.ownerSol ? ` · ${checkout.solana.ownerSol} SOL` : ""}</p>
            <p className="small muted">{t(lang, "checkoutHint")}</p>
            <p className="small muted">{t(lang, "manualPayHint")}</p>
            <div className="tabs">
              <button className={payTab === "bey" ? "on" : ""} onClick={() => { setPayTab("bey"); setProof(""); }}>Bey Wallet</button>
              <button className={payTab === "solana" ? "on" : ""} onClick={() => { setPayTab("solana"); setProof(""); }}>Solana</button>
              <button className={payTab === "xmr" ? "on" : ""} onClick={() => { setPayTab("xmr"); setProof(""); }}>{t(lang, "cakeXmrTab")}</button>
              <button className={payTab === "btc" ? "on" : ""} onClick={() => { setPayTab("btc"); setProof(""); }}>{t(lang, "cakeBtcTab")}</button>
              <button className={payTab === "cake_pay" ? "on" : ""} onClick={() => { setPayTab("cake_pay"); setProof(""); }}>{t(lang, "cakePayTab")}</button>
              <button className={payTab === "cashu" ? "on" : ""} onClick={() => { setPayTab("cashu"); setProof(""); }}>Cashu</button>
            </div>
            {payTab !== "cashu" && (
              <>
                <strong>{t(lang, "paySeller")}</strong>
                {payTab === "bey" && !checkout.sellerPayment && <p className="small muted">{t(lang, "beyMissing")}</p>}
                {payTab === "bey" && checkout.sellerPayment && (
                  <>
                    <div className="qr-card">
                      {sellerQr ? <img src={sellerQr} alt="Seller payment QR" /> : <span>QR</span>}
                      <strong>{t(lang, "sellerBey")}</strong>
                    </div>
                    <p className="mono">{checkout.sellerPayment.address}</p>
                    <p className="small">{priceText(checkout.sellerSats ?? 0, checkout.sellerFiat, lang)}</p>
                    <Button variant="outline" onClick={() => copyToClipboard(checkout.sellerPayment?.address ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyHandle")}</Button>
                    <Button variant="outline" onClick={() => copyToClipboard(checkout.sellerPayment?.copy ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
                    <a className="primary" style={{ textAlign: "center", textDecoration: "none" }} href={checkout.sellerPayment.deepLink}>{t(lang, "openWallet")}</a>
                    {checkout.sellerLightningPayment && (
                      <>
                        <strong>{t(lang, "sellerLightning")}</strong>
                        <p className="mono">{checkout.sellerLightningPayment.address}</p>
                        <Button variant="outline" onClick={() => copyToClipboard(checkout.sellerLightningPayment?.address ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyHandle")}</Button>
                      </>
                    )}
                  </>
                )}
                {payTab === "solana" && (
                  <>
                    <div className="qr-card">
                      {qr ? <img src={qr} alt="Seller Solana QR" /> : <span>QR</span>}
                      <strong>{t(lang, "sellerSolana")}</strong>
                    </div>
                    <p className="mono">{checkout.solana.copy}</p>
                    <p className="small"><Badge variant={checkout.solana.live ? "success" : "warning"}>{checkout.solana.status ?? "AWAITING_KEY"}</Badge> {t(lang, "escrowConsole")}</p>
                    <p className="small">{t(lang, "chainAmount")}: {`${checkout.solana.totalAmount ?? checkout.solana.amount ?? "—"} SOL`}</p>
                    <p className="small">{t(lang, "sellerShare")}: {checkout.solana.amount ?? "—"} SOL · {priceText(checkout.sellerSats ?? 0, checkout.sellerFiat, lang)}</p>
                    <p className="small">{t(lang, "platformFee")}: {checkout.solana.feeSol ?? "—"} SOL · {priceText(checkout.feeSats ?? 0, checkout.feeFiat, lang)}</p>
                    <p className="small">{t(lang, "devFund")}: {checkout.solana.devSol ?? "—"} SOL · {priceText(checkout.devSats ?? 0, checkout.devFiat, lang)}</p>
                    <p className="small">{t(lang, "platformFee")}: {checkout.solana.adminAddress ?? "—"}</p>
                    <p className="small">{t(lang, "devFund")}: {checkout.solana.devAddress ?? checkout.solana.adminAddress ?? "—"}</p>
                    <p className="small">{t(lang, "ownerTotal")}: {checkout.solana.ownerSol ?? checkout.solana.feeAmount ?? "—"} SOL</p>
                    <p className="small muted">{t(lang, "solanaSplitHint")}</p>
                    <p className="small muted">{t(lang, "chainQrHint")}</p>
                    <p className="small mono">{t(lang, "solanaReference")}: {checkout.solana.reference ?? "—"}</p>
                    <p className="small mono">{t(lang, "solanaMemo")}: {checkout.solana.memo ?? checkout.orderId}</p>
                    <Button variant="outline" onClick={() => copyToClipboard(checkout.solana.copy).then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
                    <Button variant="outline" onClick={() => copyToClipboard(checkout.solana.qrPayload).then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyHandle")}</Button>
                    <a className="primary" style={{ textAlign: "center", textDecoration: "none" }} href={checkout.solana.deepLink}>{t(lang, "openWallet")}</a>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => {
                        if (!checkout.solana.amount) return;
                        import("@/lib/solana-wallet").then(({ sendSolanaPayment }) => sendSolanaPayment(checkout.solana.address, checkout.solana.totalAmount ?? checkout.solana.amount ?? "", checkout.solana.memo ?? checkout.orderId, checkout.solana.reference ?? "", undefined, "backpack")).then((signature) => {
                          setProof(signature);
                          return submitProof("solana", signature);
                        }).catch((err: Error) => setError(err.message === "wallet_missing" ? "wallet_missing" : err.message));
                      }}>{t(lang, "connectBackpackSol")}</Button>
                      <Button variant="outline" onClick={() => {
                        if (!checkout.solana.amount) return;
                        import("@/lib/solana-wallet").then(({ sendSolanaPayment }) => sendSolanaPayment(checkout.solana.address, checkout.solana.totalAmount ?? checkout.solana.amount ?? "", checkout.solana.memo ?? checkout.orderId, checkout.solana.reference ?? "", undefined, "auto")).then((signature) => {
                          setProof(signature);
                          return submitProof("solana", signature);
                        }).catch((err: Error) => setError(err.message === "wallet_missing" ? "wallet_missing" : err.message));
                      }}>{t(lang, "phantomSolflare")}</Button>
                    </div>
                  </>
                )}
                {payTab === "xmr" && (
                  <>
                    <p className="small">
                      <strong>{checkout.cakeWallet?.xmr.amount ?? "—"} XMR</strong> · {formatFiat(checkout.cakeWallet?.xmr.fiat ?? checkout.fiat)}
                    </p>
                    {!checkout.cakeWallet?.xmr.address ? (
                      <p className="small muted">{t(lang, "sellerXmrMissing")}</p>
                    ) : (
                      <>
                        <div className="qr-card">
                          {qr ? <img src={qr} alt="Cake Wallet XMR QR" /> : <span>QR</span>}
                          <strong>Cake Wallet · XMR</strong>
                        </div>
                        <p className="mono">{checkout.cakeWallet.xmr.address}</p>
                        <div className="flex flex-wrap gap-2">
                          <a className="primary" style={{ textAlign: "center", textDecoration: "none" }} href={checkout.cakeWallet.xmr.uri ?? `monero:${checkout.cakeWallet.xmr.address}`}>
                            {t(lang, "openInCakeWallet")}
                          </a>
                          <Button variant="outline" onClick={() => copyToClipboard(checkout.cakeWallet?.xmr.address ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyAddress")}</Button>
                          <Button variant="outline" onClick={() => copyToClipboard(checkout.cakeWallet?.xmr.uri ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyUri")}</Button>
                        </div>
                      </>
                    )}
                  </>
                )}
                {payTab === "cake_pay" && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <strong>{t(lang, "cakePayTitle")}</strong>
                      <Badge variant="outline">XMR · BTC · Lightning</Badge>
                    </div>
                    <p className="small muted">{t(lang, "cakePayHint")}</p>
                    <p className="small">
                      <strong>{formatFiat(checkout.fiat)}</strong>
                    </p>
                    <p className="small muted">
                      ≈ {checkout.cakeWallet?.xmr.amount ?? "—"} XMR · ≈ {checkout.cakeWallet?.btc.amount ?? "—"} BTC
                    </p>
                    <p className="small muted">{t(lang, "cakePaySteps")}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => openExternalUrl("https://cakepay.com")}>
                        {t(lang, "cakePayOpen")}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(`${checkout.fiat.eur.toFixed(2)} EUR / ${checkout.fiat.usd.toFixed(2)} USD / ${checkout.fiat.pln.toFixed(2)} PLN (Order ${checkout.orderId})`)
                            .then(() => setNotice(t(lang, "copied")))
                        }
                      >
                        {t(lang, "copy")}
                      </Button>
                    </div>
                  </>
                )}
                {payTab === "btc" && (
                  <>
                    <p className="small">
                      <strong>{checkout.cakeWallet?.btc.amount ?? "—"} BTC</strong> · {formatFiat(checkout.cakeWallet?.btc.fiat ?? checkout.fiat)}
                    </p>
                    {!checkout.cakeWallet?.btc.address ? (
                      <p className="small muted">{t(lang, "sellerBtcMissing")}</p>
                    ) : (
                      <>
                        <div className="qr-card">
                          {qr ? <img src={qr} alt="Cake Wallet BTC QR" /> : <span>QR</span>}
                          <strong>Cake Wallet · BTC</strong>
                        </div>
                        <p className="mono">{checkout.cakeWallet.btc.address}</p>
                        <div className="flex flex-wrap gap-2">
                          <a className="primary" style={{ textAlign: "center", textDecoration: "none" }} href={checkout.cakeWallet.btc.uri ?? `bitcoin:${checkout.cakeWallet.btc.address}`}>
                            {t(lang, "openInCakeWallet")}
                          </a>
                          <Button variant="outline" onClick={() => copyToClipboard(checkout.cakeWallet?.btc.address ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyAddress")}</Button>
                          <Button variant="outline" onClick={() => copyToClipboard(checkout.cakeWallet?.btc.uri ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyUri")}</Button>
                        </div>
                      </>
                    )}
                  </>
                )}
                {payTab === "bey" && (
                <>
                <Separator />
                <Alert><AlertDescription>{t(lang, "platformFee")} · {t(lang, "devFund")} · {checkout.feeAddress ?? "sidewestbacker@bey.cash"} · {checkout.feeLightning ?? "npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u@npub.cash"}</AlertDescription></Alert>
                <strong>{t(lang, "platformFee")}</strong>
                <div className="qr-card">
                  {feeQr ? <img src={feeQr} alt="Fee payment QR" /> : <span>QR</span>}
                  <strong>{checkout.feeAddress ?? "sidewestbacker@bey.cash"}</strong>
                </div>
                <p className="mono">{checkout.feePayment?.address ?? checkout.feeAddress ?? "sidewestbacker@bey.cash"}</p>
                <p className="small">{priceText(checkout.feeSats ?? 0, checkout.feeFiat, lang)}{checkout.solana.feeSol ? ` · ${checkout.solana.feeSol} SOL` : ""}</p>
                <Button variant="outline" onClick={() => copyToClipboard(checkout.feePayment?.address ?? checkout.feeAddress ?? "sidewestbacker@bey.cash").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copyHandle")}</Button>
                <p className="mono">{checkout.feeLightningPayment?.address ?? checkout.feeLightning ?? ""}</p>
                <Button variant="outline" onClick={() => copyToClipboard(checkout.feeLightningPayment?.address ?? checkout.feeLightning ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "feeLightning")}</Button>
                <strong>{t(lang, "devFund")}</strong>
                <div className="qr-card">
                  {devQr ? <img src={devQr} alt="Development fund QR" /> : <span>QR</span>}
                  <strong>{checkout.feeAddress ?? "sidewestbacker@bey.cash"}</strong>
                </div>
                <p className="small">{priceText(checkout.devSats ?? 0, checkout.devFiat, lang)}{checkout.solana.devSol ? ` · ${checkout.solana.devSol} SOL` : ""}</p>
                <Button variant="outline" onClick={() => copyToClipboard(checkout.devPayment?.copy ?? checkout.feeAddress ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
                <p className="small">{t(lang, "ownerTotal")}: {priceText(checkout.ownerSats ?? 0, checkout.ownerFiat, lang)}{checkout.solana.ownerSol ? ` · ${checkout.solana.ownerSol} SOL` : ""}</p>
                </>
                )}
              </>
            )}
            {payTab === "cashu" && (
              <>
                <p className="small muted">{t(lang, "cashuSendHint")}</p>
                <p className="small muted">{t(lang, "cashuAutoCredit")}</p>
                {!checkout.cashu.mint && !checkout.cashu.address && <p className="small muted">{t(lang, "cashuMissing")}</p>}
                {checkout.cashu.mint && (
                  <>
                    <strong>{t(lang, "sellerCashuMint")}</strong>
                    <p className="mono">{checkout.cashu.mint}</p>
                    <Button variant="outline" onClick={() => copyToClipboard(checkout.cashu.mint ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
                  </>
                )}
                {checkout.cashu.address && (
                  <>
                    <strong>{t(lang, "sellerCashuAddress")}</strong>
                    <div className="qr-card">
                      {qr ? <img src={qr} alt="Cashu QR" /> : <span>QR</span>}
                      <strong>Cashu</strong>
                    </div>
                    <p className="mono">{checkout.cashu.address}</p>
                    <Button variant="outline" onClick={() => copyToClipboard(checkout.cashu.address ?? "").then(() => setNotice(t(lang, "copied")))}>{t(lang, "copy")}</Button>
                  </>
                )}
                {!checkout.cashu.address && checkout.cashu.mint && (
                  <div className="qr-card">
                    {qr ? <img src={qr} alt="Cashu mint QR" /> : <span>QR</span>}
                    <strong>{t(lang, "sellerCashuMint")}</strong>
                  </div>
                )}
                <p className="small">{priceText(checkout.priceSats, checkout.fiat, lang)}</p>
                <label>{t(lang, "cashuPaste")}<Textarea value={proof} onChange={(e) => setProof(e.target.value)} /></label>
                <Button onClick={() => submitProof("cashu").catch((err: Error) => setError(err.message))}>{t(lang, "submitProof")}</Button>
              </>
            )}
            {payTab === "solana" && (
              <>
                <label>{t(lang, "solanaSig")}<Input value={proof} onChange={(e) => setProof(e.target.value)} /></label>
                <Button onClick={() => submitProof("solana").catch((err: Error) => setError(err.message))}>{t(lang, "submitProof")}</Button>
              </>
            )}
            {(payTab === "xmr" || payTab === "btc") && (
              <>
                <label>{t(lang, "cakeTxReference")}<Input value={proof} onChange={(e) => setProof(e.target.value)} /></label>
                <Button onClick={() => submitProof(payTab).catch((err: Error) => setError(err.message))}>{t(lang, "submitProof")}</Button>
              </>
            )}
            {payTab === "cake_pay" && (
              <>
                <label>{t(lang, "cakePayOrderRef")}<Input value={proof} onChange={(e) => setProof(e.target.value)} /></label>
                <Button onClick={() => submitProof("cake_pay").catch((err: Error) => setError(err.message))}>{t(lang, "submitProof")}</Button>
              </>
            )}
            {payTab === "bey" && (
              <>
                <label>{t(lang, "paymentReference")}<Input value={proof} onChange={(e) => setProof(e.target.value)} /></label>
                <Button onClick={() => submitProof("bey").catch((err: Error) => setError(err.message))}>{t(lang, "submitProof")}</Button>
                <Button variant="outline" onClick={() => submitProof("manual").catch((err: Error) => setError(err.message))}>{t(lang, "markPaymentSent")}</Button>
              </>
            )}
            <Button variant="outline" onClick={() => setCheckout(null)}>{t(lang, "close")}</Button>
          </div>
        </div>
      )}

      <footer className="market-footer">
        <Card><CardContent className="stack pad">
        <div>
          <h2>{t(lang, "marketStats")}</h2>
          <p className="small muted">{t(lang, "marketStatsHint")}</p>
        </div>
        <Separator />
        <div className="stats-grid">
          <Card className="stat-card"><CardContent><span>{t(lang, "statUsers")}</span><strong>{marketStats ? marketStats.usersCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statActiveListings")}</span><strong>{marketStats ? marketStats.activeListingsCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statSold")}</span><strong>{marketStats ? marketStats.soldListingsCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statEscrow")}</span><strong>{marketStats ? marketStats.activeEscrowCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statCommunities")}</span><strong>{marketStats ? marketStats.communitiesCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statCities")}</span><strong>{marketStats ? marketStats.citiesCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statRegions")}</span><strong>{marketStats ? marketStats.regionsCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statWallets")}</span><strong>{marketStats ? marketStats.solanaWalletsCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card"><CardContent><span>{t(lang, "statHolders")}</span><strong>{marketStats ? marketStats.pqmHoldersCount.toLocaleString(localeFor(lang)) : "—"}</strong></CardContent></Card>
          <Card className="stat-card volume"><CardContent>
            <span>{t(lang, "statVolume")}</span>
            <strong>{marketStats ? priceText(marketStats.totalVolumeSats, marketStats.volumeFiat, lang) : "—"}</strong>
          </CardContent></Card>
        </div>
        </CardContent></Card>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="group-badge footer-group" onClick={() => openExternalUrl("https://t.me/postquantum_marketplace")}>@postquantum_marketplace</button>
          <button type="button" className="group-badge footer-group" onClick={() => openExternalUrl("https://x.com/sidewestbacker")}>{t(lang, "creatorLabel")}</button>
          <button type="button" className="group-badge footer-group" onClick={() => openExternalUrl("https://github.com/sidewestbacker/pq-marketplace")}>{t(lang, "githubRepo")}</button>
          <a className="group-badge footer-group" href="/whitepaper">{t(lang, "whitepaper")}</a>
          <Button variant="outline" size="sm" onClick={() => setWhitepaperOpen(true)}>{t(lang, "readWhitepaper")}</Button>
          <Button variant="outline" size="sm" onClick={() => setDonateOpen(true)}>{t(lang, "donate")}</Button>
        </div>
      </footer>
      <DonateDialog lang={lang} open={donateOpen} onOpenChange={setDonateOpen} onCopied={() => setNotice(t(lang, "copied"))} />
      <WhitepaperDialog lang={lang} open={whitepaperOpen} onOpenChange={setWhitepaperOpen} />

      <nav className="nav">
        {NAV.map((item) => (
          <button key={item} className={tab === item ? "on" : ""} onClick={() => { setTab(item); setNotice(""); }}>{t(lang, item)}</button>
        ))}
      </nav>
    </div>
  );
}
