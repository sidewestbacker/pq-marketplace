import { confirmTelegramLogin } from "@/lib/auth";
import { issueAdminOtp } from "@/lib/admin-auth";
import { botLang, botText, langForTelegramId } from "@/lib/bot-copy";
import { botToken, isVerifiedAdminIdentity } from "@/lib/config";
import { sql } from "@/lib/db";
import { ADMIN_ECASH, ADMIN_LIGHTNING, SUPPORT_ARBITRUM_USDC, SUPPORT_MIN_USD, SUPPORT_SOLANA_USDC } from "@/lib/donations";
import { ensureEscrow, escrowWallets, markDelivered, releaseEscrow } from "@/lib/escrow";
import { json } from "@/lib/http";
import type { Lang } from "@/lib/i18n";
import { getRates } from "@/lib/rates";
import { marketplaceStats } from "@/lib/stats";
import { appButton, storedAppUrl, telegramApi, webhookAuthorized } from "@/lib/telegram";

export const dynamic = "force-dynamic";

type TelegramFrom = { id?: number; first_name?: string; username?: string; language_code?: string };

type Update = {
  message?: {
    chat?: { id?: number; type?: string };
    from?: TelegramFrom;
    text?: string;
  };
  callback_query?: {
    id: string;
    data?: string;
    from?: TelegramFrom;
    message?: { chat?: { id?: number; type?: string } };
  };
};

const FALLBACK_APP_URL = (process.env.PQ_BASE_URL || "https://pq-marketplace.netlify.app").replace(/\/$/, "");

type Btn = { text: string; url?: string; web_app?: { url: string } };

function miniAppBtn(text: string, url: string, isPrivate: boolean): Btn {
  return isPrivate ? { text, web_app: { url } } : { text, url };
}

type BotCopySet = {
  openMarket: string;
  ranking: string;
  wallet: string;
  cakePay: string;
  whitepaper: string;
  support: string;
  adminPanel: string;
  welcomeTitle: string;
  welcomeBody: string;
  marketTitle: string;
  rankingTitle: string;
  walletTitle: string;
  walletBody: string;
  cakePayTitle: string;
  cakePayBody: string;
  openCakePayWeb: string;
  whitepaperTitle: string;
  whitepaperBody: string;
  supportTitle: string;
  supportBody: string;
  adminSummaryTitle: string;
  noData: string;
};

const COPY: Record<Lang, BotCopySet> = {
  de: {
    openMarket: "Marketplace öffnen",
    ranking: "Ranking",
    wallet: "Wallet",
    cakePay: "Cake Pay",
    whitepaper: "Whitepaper",
    support: "Unterstützen",
    adminPanel: "Admin-Panel",
    welcomeTitle: "POST QUANTUM MARKETPLACE",
    welcomeBody:
      "Physische Produkte nach Stadt & Land (mit Treffpunkt-Karte), Live Solana Escrow (88% / 10% / 2%), Split-Ranking, Backpack (Solana + EVM), Cake Wallet Login & Cake Pay, XMR/BTC Live-Kurse.",
    marketTitle: "Live-Marktübersicht",
    rankingTitle: "Split-Ranking (Gruppen · Umsatz · PQM)",
    walletTitle: "Unterstützte Wallets & Live-Kurse",
    walletBody:
      "• Backpack Wallet (Solana + EVM / Arbitrum)\n• Phantom & Solflare (Solana)\n• Cake Wallet (Kryptografisches Login + XMR & BTC)\n• Bey Wallet (Ecash) & Lightning (@npub.cash)",
    cakePayTitle: "Cake Pay · 150.000+ Händler",
    cakePayBody:
      "Bezahle Gutscheine & Prepaid-Karten (Visa/Mastercard) direkt mit XMR, BTC oder Lightning aus Cake Wallet — nur E-Mail, ohne Bank & ohne Ausweis.",
    openCakePayWeb: "cakepay.com öffnen",
    whitepaperTitle: "Whitepaper & Roadmap",
    whitepaperBody:
      "Vollständige Architektur (DE / PL / EN), Live Solana Escrow (88/10/2), Cashu PQ Mint, Backpack & Cake Wallet Integration sowie öffentliche Roadmap.",
    supportTitle: "Projekt unterstützen",
    supportBody:
      "Unterstütze die offene Entwicklung von POST QUANTUM MARKETPLACE über USDC (Arbitrum / Solana, min. $10), Bey Wallet, Lightning oder Cake Pay.",
    adminSummaryTitle: "Admin-Status (Live)",
    noData: "Noch keine Einträge",
  },
  pl: {
    openMarket: "Otwórz Marketplace",
    ranking: "Ranking",
    wallet: "Portfel",
    cakePay: "Cake Pay",
    whitepaper: "Whitepaper",
    support: "Wsparcie",
    adminPanel: "Panel Admina",
    welcomeTitle: "POST QUANTUM MARKETPLACE",
    welcomeBody:
      "Produkty fizyczne według miast i krajów (z mapą spotkań), Live Solana Escrow (88% / 10% / 2%), Podzielony Ranking, Backpack (Solana + EVM), logowanie Cake Wallet i Cake Pay, kursy XMR/BTC na żywo.",
    marketTitle: "Statystyki rynku na żywo",
    rankingTitle: "Podzielony Ranking (Grupy · Obrót · PQM)",
    walletTitle: "Obsługiwane portfele i kursy na żywo",
    walletBody:
      "• Backpack Wallet (Solana + EVM / Arbitrum)\n• Phantom i Solflare (Solana)\n• Cake Wallet (Logowanie kryptograficzne + XMR i BTC)\n• Bey Wallet (Ecash) i Lightning (@npub.cash)",
    cakePayTitle: "Cake Pay · 150 000+ marek",
    cakePayBody:
      "Kupuj karty podarunkowe i prepaid Visa/Mastercard bezpośrednio za XMR, BTC lub Lightning z Cake Wallet — tylko e-mail, bez banku i bez ID.",
    openCakePayWeb: "Otwórz cakepay.com",
    whitepaperTitle: "Whitepaper i Roadmapa",
    whitepaperBody:
      "Pełna architektura (DE / PL / EN), Live Solana Escrow (88/10/2), Cashu PQ Mint, Backpack i Cake Wallet oraz publiczna Roadmapa.",
    supportTitle: "Wesprzyj projekt",
    supportBody:
      "Wesprzyj rozwój POST QUANTUM MARKETPLACE przez USDC (Arbitrum / Solana, min. $10), Bey Wallet, Lightning lub Cake Pay.",
    adminSummaryTitle: "Status administratora (Live)",
    noData: "Brak danych",
  },
  en: {
    openMarket: "Open Marketplace",
    ranking: "Leaderboard",
    wallet: "Wallet",
    cakePay: "Cake Pay",
    whitepaper: "Whitepaper",
    support: "Support",
    adminPanel: "Admin Panel",
    welcomeTitle: "POST QUANTUM MARKETPLACE",
    welcomeBody:
      "Physical goods by city & country (with meetup map), Live Solana Escrow (88% / 10% / 2%), Split Leaderboard, Backpack (Solana + EVM), Cake Wallet Login & Cake Pay, live XMR/BTC rates.",
    marketTitle: "Live Marketplace Stats",
    rankingTitle: "Split Leaderboard (Groups · Volume · PQM)",
    walletTitle: "Supported Wallets & Live Rates",
    walletBody:
      "• Backpack Wallet (Solana + EVM / Arbitrum)\n• Phantom & Solflare (Solana)\n• Cake Wallet (Cryptographic Login + XMR & BTC)\n• Bey Wallet (Ecash) & Lightning (@npub.cash)",
    cakePayTitle: "Cake Pay · 150,000+ Merchants",
    cakePayBody:
      "Buy gift cards & prepaid Visa/Mastercard cards directly with XMR, BTC, or Lightning from Cake Wallet — email only, no bank, no ID.",
    openCakePayWeb: "Open cakepay.com",
    whitepaperTitle: "Whitepaper & Roadmap",
    whitepaperBody:
      "Full architecture (DE / PL / EN), Live Solana Escrow (88/10/2), Cashu PQ Mint, Backpack & Cake Wallet support, and public Roadmap.",
    supportTitle: "Support the Project",
    supportBody:
      "Support POST QUANTUM MARKETPLACE development via USDC (Arbitrum / Solana, min. $10), Bey Wallet, Lightning, or Cake Pay.",
    adminSummaryTitle: "Admin Status (Live)",
    noData: "No entries yet",
  },
  ru: {
    openMarket: "Открыть Marketplace",
    ranking: "Рейтинг",
    wallet: "Кошелёк",
    cakePay: "Cake Pay",
    whitepaper: "Whitepaper",
    support: "Поддержка",
    adminPanel: "Админ-панель",
    welcomeTitle: "POST QUANTUM MARKETPLACE",
    welcomeBody:
      "Физические товары по городам и странам (с картой встреч), Live Solana Escrow (88% / 10% / 2%), разделённый рейтинг, Backpack (Solana + EVM), вход через Cake Wallet и Cake Pay, живые курсы XMR/BTC.",
    marketTitle: "Статистика рынка онлайн",
    rankingTitle: "Рейтинг (Группы · Оборот · PQM)",
    walletTitle: "Поддерживаемые кошельки и курсы",
    walletBody:
      "• Backpack Wallet (Solana + EVM / Arbitrum)\n• Phantom и Solflare (Solana)\n• Cake Wallet (Криптографический вход + XMR и BTC)\n• Bey Wallet (Ecash) и Lightning (@npub.cash)",
    cakePayTitle: "Cake Pay · 150 000+ брендов",
    cakePayBody:
      "Подарочные и предоплаченные карты Visa/Mastercard за XMR, BTC или Lightning прямо из Cake Wallet — только e-mail, без банка и ID.",
    openCakePayWeb: "Открыть cakepay.com",
    whitepaperTitle: "Whitepaper и Roadmap",
    whitepaperBody:
      "Полная архитектура (DE / PL / EN), Live Solana Escrow (88/10/2), Cashu PQ Mint, Backpack и Cake Wallet, публичная дорожная карта.",
    supportTitle: "Поддержать проект",
    supportBody:
      "Поддержите развитие POST QUANTUM MARKETPLACE через USDC (Arbitrum / Solana, мин. $10), Bey Wallet, Lightning или Cake Pay.",
    adminSummaryTitle: "Статус администратора (Live)",
    noData: "Пока нет данных",
  },
  uk: {
    openMarket: "Відкрити Marketplace",
    ranking: "Рейтинг",
    wallet: "Гаманець",
    cakePay: "Cake Pay",
    whitepaper: "Whitepaper",
    support: "Підтримка",
    adminPanel: "Адмін-панель",
    welcomeTitle: "POST QUANTUM MARKETPLACE",
    welcomeBody:
      "Фізичні товари за містами та країнами (з картою зустрічей), Live Solana Escrow (88% / 10% / 2%), розділений рейтинг, Backpack (Solana + EVM), вхід через Cake Wallet і Cake Pay, живі курси XMR/BTC.",
    marketTitle: "Статистика ринку наживо",
    rankingTitle: "Рейтинг (Групи · Обіг · PQM)",
    walletTitle: "Підтримувані гаманці та курси",
    walletBody:
      "• Backpack Wallet (Solana + EVM / Arbitrum)\n• Phantom і Solflare (Solana)\n• Cake Wallet (Криптографічний вхід + XMR і BTC)\n• Bey Wallet (Ecash) і Lightning (@npub.cash)",
    cakePayTitle: "Cake Pay · 150 000+ брендів",
    cakePayBody:
      "Подарункові та передплачені картки Visa/Mastercard за XMR, BTC або Lightning прямо з Cake Wallet — лише e-mail, без банку та ID.",
    openCakePayWeb: "Відкрити cakepay.com",
    whitepaperTitle: "Whitepaper та Roadmap",
    whitepaperBody:
      "Повна архітектура (DE / PL / EN), Live Solana Escrow (88/10/2), Cashu PQ Mint, Backpack і Cake Wallet, публічна дорожня карта.",
    supportTitle: "Підтримати проєкт",
    supportBody:
      "Підтримайте розвиток POST QUANTUM MARKETPLACE через USDC (Arbitrum / Solana, мін. $10), Bey Wallet, Lightning або Cake Pay.",
    adminSummaryTitle: "Статус адміністратора (Live)",
    noData: "Поки немає даних",
  },
};

function c(lang: Lang): BotCopySet {
  return COPY[lang] ?? COPY.de;
}

async function rememberTelegramLang(from: TelegramFrom | undefined) {
  if (!from?.id || !from.language_code) return;
  await sql(
    "update users set language = coalesce(language, $2) where telegram_id = $1",
    [String(from.id), botLang(from.language_code)],
  ).catch(() => undefined);
}

async function sendMsg(chatId: number, text: string, inlineKeyboard?: Btn[][]) {
  await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: inlineKeyboard ? { inline_keyboard: inlineKeyboard } : undefined,
    disable_web_page_preview: true,
  });
}

async function handleCallback(update: NonNullable<Update["callback_query"]>) {
  const data = update.data ?? "";
  const fromId = update.from?.id ? String(update.from.id) : "";
  const lang = update.from?.language_code ? botLang(update.from.language_code) : await langForTelegramId(fromId);
  await rememberTelegramLang(update.from);
  const match = /^(confirm_pay|confirm_recv):(ord_[a-z0-9_]+)$/i.exec(data);
  if (!match || !fromId) {
    await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "unknownAction") });
    return;
  }
  const users = await sql<{ id: string }>("select id from users where telegram_id = $1", [fromId]);
  const userId = users[0]?.id;
  const orders = await sql<{ id: string; buyer_id: string; seller_id: string; status: string; payment_confirmed_at: string | null }>(
    "select id, buyer_id, seller_id, status, payment_confirmed_at from orders where id = $1",
    [match[2]],
  );
  const order = orders[0];
  if (!userId || !order) {
    await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "missingOrder") });
    return;
  }
  try {
    const escrow = await ensureEscrow(order.id);
    if (match[1] === "confirm_pay") {
      await markDelivered(escrow, userId, "");
      await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "paymentConfirmed") });
      return;
    }
    if (escrow.buyer_id !== userId || escrow.state !== "delivered") {
      await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "cannotConfirmDelivery") });
      return;
    }
    await releaseEscrow(escrow, userId, "buyer_release");
    await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "orderCompleted") });
  } catch {
    await telegramApi("answerCallbackQuery", {
      callback_query_id: update.id,
      text: botText(lang, match[1] === "confirm_pay" ? "cannotConfirmPay" : "cannotConfirmDelivery"),
    });
  }
}

export async function POST(request: Request) {
  if (!botToken()) return json({ ok: false, error: "bot_token_missing" }, 503);
  if (!webhookAuthorized(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  const update = (await request.json().catch(() => null)) as Update | null;
  if (!update) return json({ ok: true });

  if (update.callback_query) {
    await handleCallback(update.callback_query);
    return json({ ok: true });
  }

  const chatId = update.message?.chat?.id;
  const isPrivate = update.message?.chat?.type === "private";
  const text = update.message?.text?.trim() ?? "";
  if (!chatId || !text.startsWith("/")) return json({ ok: true });

  const lang = botLang(update.message?.from?.language_code);
  const copy = c(lang);
  await rememberTelegramLang(update.message?.from);
  const appUrl = ((await storedAppUrl()) || FALLBACK_APP_URL).replace(/\/$/, "");
  const command = text.split(/\s+/)[0]?.split("@")[0]?.toLowerCase() ?? "";
  const payload = text.split(/\s+/)[1] ?? "";

  if (command === "/start") {
    const loginMatch = /^login_([0-9a-f]{32})$/i.exec(payload);
    if (loginMatch) {
      const from = update.message?.from;
      if (!from?.id) {
        await sendMsg(chatId, botText(lang, "loginExpired"));
        return json({ ok: true });
      }
      const confirmed = await confirmTelegramLogin(loginMatch[1].toLowerCase(), {
        id: from.id,
        username: from.username,
        first_name: from.first_name,
        language_code: from.language_code,
      });
      if (!confirmed) {
        await sendMsg(chatId, botText(lang, "loginExpired"));
        return json({ ok: true });
      }
      const loginUrl = `${appUrl}/#login_code=${confirmed.code}`;
      await sendMsg(chatId, botText(lang, "loginReady"), [[{ text: botText(lang, "loginOpen"), url: loginUrl }]]);
      return json({ ok: true });
    }
    const listingMatch = /^listing_(lst_[a-z0-9_]+)$/i.exec(payload);
    if (listingMatch) {
      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: botText(lang, "listingReady"),
        reply_markup: appButton(appUrl, listingMatch[1], lang),
        disable_web_page_preview: true,
      });
      return json({ ok: true });
    }

    await sendMsg(
      chatId,
      `${copy.welcomeTitle}\n\n${copy.welcomeBody}`,
      [
        [miniAppBtn(copy.openMarket, `${appUrl}/`, isPrivate)],
        [
          miniAppBtn(copy.ranking, `${appUrl}/?tab=ranking`, isPrivate),
          miniAppBtn(copy.wallet, `${appUrl}/?tab=wallet`, isPrivate),
        ],
        [
          miniAppBtn(copy.cakePay, `${appUrl}/?open=cakepay`, isPrivate),
          miniAppBtn(copy.whitepaper, `${appUrl}/whitepaper`, isPrivate),
        ],
        [miniAppBtn(copy.support, `${appUrl}/?open=support`, isPrivate)],
      ],
    );
    return json({ ok: true });
  }

  if (command === "/market") {
    const [stats, rates] = await Promise.all([marketplaceStats(), getRates()]);
    const lines = [
      `${copy.marketTitle}`,
      ``,
      `• Active listings: ${stats.activeListingsCount}`,
      `• Communities: ${stats.communitiesCount}`,
      `• Completed orders: ${stats.soldListingsCount}`,
      `• Volume: ${stats.totalVolumeSats.toLocaleString("en-US")} sats (${stats.volumeFiat.eur.toFixed(2)} EUR)`,
      ``,
      `BTC: ${Math.round(rates.eurPerBtc)} EUR · ${Math.round(rates.usdPerBtc)} USD · ${Math.round(rates.plnPerBtc)} PLN`,
      `XMR: ${rates.eurPerXmr.toFixed(2)} EUR · ${rates.usdPerXmr.toFixed(2)} USD · ${rates.plnPerXmr.toFixed(2)} PLN`,
      `SOL: ${rates.eurPerSol.toFixed(2)} EUR · ${rates.usdPerSol.toFixed(2)} USD · ${rates.plnPerSol.toFixed(2)} PLN`,
    ];
    await sendMsg(chatId, lines.join("\n"), [[miniAppBtn(copy.openMarket, `${appUrl}/`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/ranking") {
    const [groups, topUsers] = await Promise.all([
      sql<{ name: string; city: string; country_flag: string | null; volume_sats: string | number }>(
        `select g.name, g.city, g.country_flag, coalesce(sum(o.price_sats), 0) as volume_sats
         from sales_groups g
         left join listings l on l.group_id = g.id
         left join orders o on o.listing_id = l.id and o.status in ('completed', 'released')
         group by g.id
         order by coalesce(sum(o.price_sats), 0) desc, g.created_at asc
         limit 5`,
      ).catch(() => []),
      sql<{ display_name: string; volume_sats: string | number }>(
        `with uo as (
           select seller_id as uid, price_sats from orders where status in ('completed', 'released')
           union all
           select buyer_id as uid, price_sats from orders where status in ('completed', 'released')
         )
         select u.display_name, coalesce(sum(uo.price_sats), 0) as volume_sats
         from uo join users u on u.id = uo.uid
         where u.is_seed = false and coalesce(u.banned, false) = false
         group by u.id, u.display_name
         order by sum(uo.price_sats) desc
         limit 5`,
      ).catch(() => []),
    ]);
    const groupLines = groups.length
      ? groups.map((g, i) => `#${i + 1} ${g.country_flag ? g.country_flag + " " : ""}${g.name} (${g.city}) — ${Number(g.volume_sats).toLocaleString("en-US")} sats`)
      : [copy.noData];
    const userLines = topUsers.length
      ? topUsers.map((u, i) => `#${i + 1} ${u.display_name} — ${Number(u.volume_sats).toLocaleString("en-US")} sats`)
      : [copy.noData];
    const msg = [
      copy.rankingTitle,
      "",
      "Groups:",
      ...groupLines,
      "",
      "Top Volume:",
      ...userLines,
      "",
      "PQM (Solana): min. 100,000 PQM",
    ].join("\n");
    await sendMsg(chatId, msg, [[miniAppBtn(copy.ranking, `${appUrl}/?tab=ranking`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/wallet") {
    const rates = await getRates();
    const msg = [
      copy.walletTitle,
      "",
      copy.walletBody,
      "",
      `BTC: ${Math.round(rates.eurPerBtc)} EUR · ${Math.round(rates.usdPerBtc)} USD · ${Math.round(rates.plnPerBtc)} PLN`,
      `XMR: ${rates.eurPerXmr.toFixed(2)} EUR · ${rates.usdPerXmr.toFixed(2)} USD · ${rates.plnPerXmr.toFixed(2)} PLN`,
      `SOL: ${rates.eurPerSol.toFixed(2)} EUR · ${rates.usdPerSol.toFixed(2)} USD · ${rates.plnPerSol.toFixed(2)} PLN`,
    ].join("\n");
    await sendMsg(chatId, msg, [[miniAppBtn(copy.wallet, `${appUrl}/?tab=wallet`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/cakepay") {
    const msg = `${copy.cakePayTitle}\n\n${copy.cakePayBody}`;
    await sendMsg(chatId, msg, [
      [miniAppBtn(copy.cakePay, `${appUrl}/?open=cakepay`, isPrivate)],
      [{ text: copy.openCakePayWeb, url: "https://cakepay.com" }],
    ]);
    return json({ ok: true });
  }

  if (command === "/whitepaper") {
    const msg = `${copy.whitepaperTitle}\n\n${copy.whitepaperBody}`;
    await sendMsg(chatId, msg, [
      [miniAppBtn(copy.whitepaper, `${appUrl}/whitepaper`, isPrivate)],
      [
        { text: "GitHub", url: "https://github.com/sidewestbacker/pq-marketplace" },
        { text: "X @sidewestbacker", url: "https://x.com/sidewestbacker" },
      ],
    ]);
    return json({ ok: true });
  }

  if (command === "/support") {
    const lines = [
      copy.supportTitle,
      "",
      copy.supportBody,
      "",
      `• Bey Wallet (Ecash): ${ADMIN_ECASH}`,
      `• Lightning: ${ADMIN_LIGHTNING}`,
      SUPPORT_ARBITRUM_USDC ? `• USDC (Arbitrum, min. $${SUPPORT_MIN_USD}): ${SUPPORT_ARBITRUM_USDC}` : "",
      SUPPORT_SOLANA_USDC ? `• USDC (Solana, min. $${SUPPORT_MIN_USD}): ${SUPPORT_SOLANA_USDC}` : "",
      `• Cake Pay: https://cakepay.com`,
    ].filter(Boolean);
    await sendMsg(chatId, lines.join("\n"), [[miniAppBtn(copy.support, `${appUrl}/?open=support`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/sell") {
    await sendMsg(chatId, botText(lang, "sell"), [[miniAppBtn(copy.openMarket, `${appUrl}/?tab=sell`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/orders") {
    await sendMsg(chatId, botText(lang, "orders"), [[miniAppBtn(copy.openMarket, `${appUrl}/?tab=orders`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/help") {
    await sendMsg(chatId, botText(lang, "help"), [[miniAppBtn(copy.openMarket, `${appUrl}/`, isPrivate)]]);
    return json({ ok: true });
  }

  if (command === "/admin") {
    const fromId = update.message?.from?.id ? String(update.message.from.id) : "";
    if (!isVerifiedAdminIdentity(fromId)) {
      await sendMsg(chatId, botText(lang, "adminOnly"));
      return json({ ok: true });
    }
    const [stats, escrowWallet, issued] = await Promise.all([
      marketplaceStats().catch(() => null),
      escrowWallets().catch(() => null),
      issueAdminOtp(appUrl, fromId).catch(() => ({ sent: false })),
    ]);
    const summary = [
      copy.adminSummaryTitle,
      "",
      stats ? `• Users: ${stats.usersCount} · Active listings: ${stats.activeListingsCount} · Active escrows: ${stats.activeEscrowCount}` : "• DB: connected",
      escrowWallet ? `• Solana Escrow: ${escrowWallet.status} (${escrowWallet.solanaAddress.slice(0, 8)}…)` : "",
      issued.sent ? "" : botText(lang, "adminOtpHint"),
    ].filter(Boolean).join("\n");
    await sendMsg(chatId, summary, [[miniAppBtn(copy.adminPanel, `${appUrl}/?tab=admin`, isPrivate)]]);
    return json({ ok: true });
  }

  return json({ ok: true });
}
