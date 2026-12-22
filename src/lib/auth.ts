import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { BOT_USERNAME, botToken } from "./config";
import { sql } from "./db";
import { newId, newSessionId } from "./ids";
import { detectLang } from "./i18n";
import { verifyInitData, verifyTelegramLogin, type TelegramProfile } from "./telegram-verify";
import { ensureCustomerWallets } from "./wallets";
import { cookieSecure } from "./cookie-secure";
import { reservedPaymentDestination } from "./donations";

export { verifyInitData, verifyTelegramLogin, type TelegramProfile };

export type SessionUser = {
  id: string;
  telegramId: string | null;
  username: string | null;
  displayName: string;
  photoUrl: string | null;
  lightningAddress: string | null;
  lightningPay: string | null;
  cashuMint: string | null;
  cashuRequest: string | null;
  nostrNip05: string | null;
  xmrAddress: string | null;
  btcAddress: string | null;
  evmAddress: string | null;
  cakeWalletAddress: string | null;
  cakeWalletChain: string | null;
  authProvider: string;
  defaultCity: string | null;
  defaultRegion: string | null;
  language: string | null;
  isDemo: boolean;
  kind: "telegram" | "cake" | "web";
};

type UserRow = {
  id: string;
  telegram_id: string | null;
  username: string | null;
  display_name: string;
  photo_url: string | null;
  lightning_address: string | null;
  lightning_pay: string | null;
  cashu_mint: string | null;
  cashu_request: string | null;
  nostr_nip05: string | null;
  xmr_address?: string | null;
  btc_address?: string | null;
  evm_address?: string | null;
  cake_wallet_address?: string | null;
  cake_wallet_chain?: string | null;
  auth_provider?: string | null;
  default_city: string | null;
  default_region: string | null;
  language: string | null;
  is_demo: boolean;
};

const COOKIE = "pq_session";
const LOGIN_TTL_MS = 10 * 60_000;

function mapUser(row: UserRow, kind: "telegram" | "cake" | "web"): SessionUser {
  return {
    id: row.id,
    telegramId: row.telegram_id,
    username: row.username,
    displayName: row.display_name,
    photoUrl: row.photo_url,
    lightningAddress: row.lightning_address,
    lightningPay: row.lightning_pay ?? null,
    cashuMint: row.cashu_mint,
    cashuRequest: row.cashu_request,
    nostrNip05: row.nostr_nip05,
    xmrAddress: row.xmr_address ?? null,
    btcAddress: row.btc_address ?? null,
    evmAddress: row.evm_address ?? null,
    cakeWalletAddress: row.cake_wallet_address ?? null,
    cakeWalletChain: row.cake_wallet_chain ?? null,
    authProvider: row.auth_provider || (row.cake_wallet_address ? "cake_wallet" : "telegram"),
    defaultCity: row.default_city,
    defaultRegion: row.default_region,
    language: row.language,
    isDemo: row.is_demo,
    kind,
  };
}

export async function createSessionForUser(userId: string, kind: "telegram" | "cake" = "telegram"): Promise<string> {
  const id = newSessionId();
  const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  await sql("insert into sessions (id, user_id, kind, expires_at) values ($1, $2, $3, $4)", [id, userId, kind, expires]);
  return id;
}

async function createSession(userId: string): Promise<string> {
  return createSessionForUser(userId, "telegram");
}

export async function setSessionCookie(sessionId: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: await cookieSecure(),
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
}

export async function readSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const sessionId = jar.get(COOKIE)?.value;
  if (!sessionId || !/^[0-9a-f]{64}$/.test(sessionId)) return null;
  const rows = await sql<UserRow & { kind: "telegram" | "cake" | "web" }>(
    `select u.*, s.kind
     from sessions s
     join users u on u.id = s.user_id
     where s.id = $1 and s.expires_at > now()`,
    [sessionId],
  );
  const row = rows[0];
  if (!row) return null;
  if (!row.telegram_id && !row.cake_wallet_address) return null;
  await ensureCustomerWallets(row.id);
  return mapUser(row, row.kind === "cake" ? "cake" : row.telegram_id ? "telegram" : "web");
}

export const RESERVED_HANDLES = new Set(["sidewestbacker", "pqmarketbot", "postquantum_marketplace"]);
export const RESERVED_BEY_ADDRESSES = new Set(["sidewestbacker@bey.cash", "pay@bey.cash"]);

export function reservedBeyAddress(value: string | null | undefined): boolean {
  return RESERVED_BEY_ADDRESSES.has((value ?? "").trim().toLowerCase()) || reservedPaymentDestination(value);
}

export function reservedIdentity(value: string | null | undefined): boolean {
  const normalized = (value ?? "").trim().toLowerCase().replace(/^@/, "");
  if (!normalized) return false;
  if (RESERVED_HANDLES.has(normalized) || RESERVED_BEY_ADDRESSES.has(normalized)) return true;
  const local = normalized.endsWith("@bey.cash") ? normalized.slice(0, -"@bey.cash".length) : "";
  return Boolean(local && RESERVED_HANDLES.has(local));
}

export async function upsertTelegramUser(profile: TelegramProfile): Promise<string> {
  const telegramId = String(profile.id ?? "");
  if (!/^[0-9]{1,20}$/.test(telegramId)) throw new Error("invalid_telegram_id");
  const displayName = [profile.first_name, profile.last_name].filter(Boolean).join(" ").slice(0, 80) || "Telegram";
  const username = profile.username?.replace(/^@/, "").slice(0, 32) || null;
  const photo = profile.photo_url && profile.photo_url.startsWith("https://") ? profile.photo_url.slice(0, 500) : null;
  const language = profile.language_code ? detectLang(profile.language_code) : null;
  const existing = await sql<UserRow>("select * from users where telegram_id = $1", [telegramId]);
  let userId = existing[0]?.id;
  if (!userId) {
    userId = newId("tg");
    try {
      await sql(
        `insert into users (id, telegram_id, username, display_name, photo_url, is_demo, language)
         values ($1, $2, $3, $4, $5, false, $6)`,
        [userId, telegramId, username, displayName, photo, language],
      );
    } catch {
      const again = await sql<{ id: string }>("select id from users where telegram_id = $1", [telegramId]);
      if (!again[0]) throw new Error("telegram_user_failed");
      userId = again[0].id;
    }
  } else {
    await sql(
      `update users set username = $2, display_name = $3, photo_url = coalesce($4, photo_url), language = coalesce(language, $5) where id = $1`,
      [userId, username, displayName, photo, language],
    );
  }
  await ensureCustomerWallets(userId);
  return userId;
}

export async function loginTelegramProfile(profile: TelegramProfile): Promise<SessionUser> {
  const userId = await upsertTelegramUser(profile);
  const sessionId = await createSession(userId);
  await setSessionCookie(sessionId);
  const user = await readSession();
  if (!user) throw new Error("telegram session failed");
  return user;
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: await cookieSecure(), path: "/", maxAge: 0 });
}

export async function loginTelegram(initData: string): Promise<SessionUser | null> {
  const token = botToken();
  if (!token) return null;
  const verified = verifyInitData(initData, token);
  if (!verified?.user) return null;
  let profile: TelegramProfile;
  try {
    profile = JSON.parse(verified.user) as TelegramProfile;
  } catch {
    return null;
  }
  if (!profile.id) return null;
  return loginTelegramProfile(profile);
}

function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function startTelegramLogin(): Promise<{ nonce: string; botUrl: string; expiresAt: string }> {
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + LOGIN_TTL_MS).toISOString();
  await sql(
    "insert into telegram_logins (id, nonce_hash, status, expires_at) values ($1, $2, 'pending', $3)",
    [newId("tgl"), hashSecret(nonce), expiresAt],
  );
  return {
    nonce,
    botUrl: `https://t.me/${BOT_USERNAME}?start=login_${nonce}`,
    expiresAt,
  };
}

export async function confirmTelegramLogin(nonce: string, profile: TelegramProfile): Promise<{ code: string; userId: string } | null> {
  if (!/^[0-9a-f]{32}$/.test(nonce)) return null;
  const rows = await sql<{ id: string; status: string; expires_at: string }>(
    "select id, status, expires_at from telegram_logins where nonce_hash = $1",
    [hashSecret(nonce)],
  );
  const login = rows[0];
  if (!login || login.status !== "pending" || new Date(login.expires_at).getTime() <= Date.now()) return null;
  const userId = await upsertTelegramUser(profile);
  const code = randomBytes(24).toString("hex");
  const updated = await sql<{ id: string }>(
    `update telegram_logins
     set status = 'confirmed', telegram_id = $2, user_id = $3, code_hash = $4
     where id = $1 and status = 'pending' and expires_at > now()
     returning id`,
    [login.id, String(profile.id), userId, hashSecret(code)],
  );
  if (!updated[0]) return null;
  return { code, userId };
}

async function consumeLogin(whereSql: string, value: string): Promise<SessionUser | null> {
  const rows = await sql<{ id: string; user_id: string | null; status: string; expires_at: string }>(
    `select id, user_id, status, expires_at from telegram_logins where ${whereSql}`,
    [hashSecret(value)],
  );
  const login = rows[0];
  if (!login?.user_id || login.status !== "confirmed" || new Date(login.expires_at).getTime() <= Date.now()) return null;
  const consumed = await sql<{ id: string }>(
    `update telegram_logins set status = 'consumed', consumed_at = now()
     where id = $1 and status = 'confirmed' and expires_at > now()
     returning id`,
    [login.id],
  );
  if (!consumed[0]) return null;
  const sessionId = await createSession(login.user_id);
  await setSessionCookie(sessionId);
  await ensureCustomerWallets(login.user_id);
  return readSession();
}

export async function consumeTelegramLoginNonce(nonce: string): Promise<SessionUser | null | "pending"> {
  if (!/^[0-9a-f]{32}$/.test(nonce)) return null;
  const rows = await sql<{ status: string; expires_at: string }>(
    "select status, expires_at from telegram_logins where nonce_hash = $1",
    [hashSecret(nonce)],
  );
  const login = rows[0];
  if (!login || new Date(login.expires_at).getTime() <= Date.now()) return null;
  if (login.status === "pending") return "pending";
  if (login.status !== "confirmed") return null;
  return consumeLogin("nonce_hash = $1", nonce);
}

export async function consumeTelegramLoginCode(code: string): Promise<SessionUser | null> {
  if (!/^[0-9a-f]{48}$/.test(code)) return null;
  return consumeLogin("code_hash = $1", code);
}

export function publicUser(user: SessionUser) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    photoUrl: user.photoUrl,
    lightningAddress: user.lightningAddress,
    lightningPay: user.lightningPay,
    cashuMint: user.cashuMint,
    cashuRequest: user.cashuRequest,
    beyWalletAddress: user.lightningAddress,
    ecashAddress: user.lightningAddress,
    cashuMintUrl: user.cashuMint,
    cashuAddress: user.cashuRequest,
    nostrNip05: user.nostrNip05,
    xmrAddress: user.xmrAddress,
    btcAddress: user.btcAddress,
    evmAddress: user.evmAddress,
    cakeWalletAddress: user.cakeWalletAddress,
    cakeWalletChain: user.cakeWalletChain,
    authProvider: user.authProvider,
    lightningAddressVerified: false,
    nostrNip05Verified: false,
    defaultCity: user.defaultCity,
    defaultRegion: user.defaultRegion,
    language: user.language,
    isDemo: user.isDemo,
    kind: user.kind,
    telegramLinked: Boolean(user.telegramId),
  };
}
