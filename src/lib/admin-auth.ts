import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cookieSecure } from "./cookie-secure";
import { botToken, isVerifiedAdminIdentity, OWNER_TELEGRAM_ID } from "./config";
import { sql } from "./db";
import { newId, newSessionId } from "./ids";
import { type SessionUser } from "./auth";
import { notifyUser } from "./telegram";
import { botText, langForTelegramId } from "./bot-copy";

const COOKIE = "pq_admin";
const OTP_TTL_MS = 5 * 60_000;
const SESSION_TTL_MS = 12 * 60 * 60_000;
const MAX_OTP_ATTEMPTS = 5;

export type AdminSession = {
  telegramId: string;
  method: "telegram" | "otp";
};

async function pepper(): Promise<string> {
  const rows = await sql<{ value: string }>("select value from app_secrets where key = 'admin_pepper'");
  if (rows[0]?.value) return rows[0].value;
  const value = randomBytes(32).toString("hex");
  await sql(
    `insert into app_secrets (key, value) values ('admin_pepper', $1)
     on conflict (key) do nothing`,
    [value],
  );
  const again = await sql<{ value: string }>("select value from app_secrets where key = 'admin_pepper'");
  return again[0]?.value ?? value;
}

function hashCode(secret: string, code: string): string {
  return createHmac("sha256", secret).update(code).digest("hex");
}

function signSessionId(secret: string, sessionId: string): string {
  return createHmac("sha256", secret).update(`pq_admin_session:${sessionId}`).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function setAdminCookie(sessionId: string): Promise<void> {
  const secret = await pepper();
  const signed = `${sessionId}.${signSessionId(secret, sessionId)}`;
  const jar = await cookies();
  jar.set(COOKIE, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: await cookieSecure(),
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function clearAdminCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: await cookieSecure(), path: "/", maxAge: 0 });
}

async function parseVerifiedCookieSessionId(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot !== 64) return null;
  const sessionId = raw.slice(0, 64);
  const sig = raw.slice(65);
  if (!/^[0-9a-f]{64}$/.test(sessionId) || !/^[A-Za-z0-9_-]{40,64}$/.test(sig)) return null;
  const secret = await pepper();
  const expectedSig = signSessionId(secret, sessionId);
  if (!safeEqual(sig, expectedSig)) return null;
  return sessionId;
}

async function createAdminSession(telegramId: string, method: AdminSession["method"]): Promise<AdminSession> {
  if (!isVerifiedAdminIdentity(telegramId)) {
    throw new Error("forbidden");
  }
  const id = newSessionId();
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await sql(
    "insert into admin_sessions (id, telegram_id, method, expires_at) values ($1, $2, $3, $4)",
    [id, telegramId, method, expires],
  );
  await setAdminCookie(id);
  return { telegramId, method };
}

export async function readAdmin(): Promise<AdminSession | null> {
  const sessionId = await parseVerifiedCookieSessionId();
  if (!sessionId) return null;
  const rows = await sql<{ telegram_id: string; method: string }>(
    "select telegram_id, method from admin_sessions where id = $1 and expires_at > now() and method in ('telegram', 'otp')",
    [sessionId],
  );
  const row = rows[0];
  if (!row || !isVerifiedAdminIdentity(row.telegram_id)) return null;
  return { telegramId: row.telegram_id, method: row.method as AdminSession["method"] };
}

export async function grantTelegramAdmin(user: SessionUser): Promise<boolean> {
  if (user.kind !== "telegram" || !isVerifiedAdminIdentity(user.telegramId)) return false;
  await createAdminSession(user.telegramId ?? OWNER_TELEGRAM_ID, "telegram");
  return true;
}

export async function issueAdminOtp(appUrl?: string, targetTelegramId = OWNER_TELEGRAM_ID): Promise<{ sent: boolean; reason?: string }> {
  if (!botToken()) return { sent: false, reason: "bot_token_missing" };
  if (!isVerifiedAdminIdentity(targetTelegramId)) return { sent: false, reason: "forbidden" };
  const recent = await sql<{ created_at: string }>(
    "select created_at from admin_otps order by created_at desc limit 1",
  );
  if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 60_000) {
    return { sent: false, reason: "otp_cooldown" };
  }
  // 256-bit cryptographically strong single-use token (43 base64url chars)
  const token = randomBytes(32).toString("base64url");
  const secret = await pepper();
  await sql("update admin_otps set consumed_at = now() where consumed_at is null");
  await sql(
    "insert into admin_otps (id, code_hash, expires_at) values ($1, $2, $3)",
    [newId("otp"), hashCode(secret, token), new Date(Date.now() + OTP_TTL_MS).toISOString()],
  );
  const lang = await langForTelegramId(targetTelegramId);
  const cleanOrigin = appUrl ? appUrl.replace(/\/+$/, "") : "";
  const oneTapLink = cleanOrigin ? `${cleanOrigin}/?tab=admin#admin_token=${token}` : "";
  const message = [
    botText(lang, "adminOtp"),
    token,
    botText(lang, "adminOtpHint"),
  ].join("\n");
  await notifyUser(
    targetTelegramId,
    message,
    oneTapLink ? { text: "Admin Panel (1-tap)", url: oneTapLink } : undefined,
  );
  return { sent: true };
}

export async function verifyAdminOtp(rawToken: string): Promise<AdminSession | null> {
  const cleaned = rawToken.trim();
  // Strictly reject weak/short/6-digit codes; require >= 32 base64url/hex chars (>= 128-256 bits entropy)
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(cleaned)) return null;
  const rows = await sql<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts from admin_otps
     where consumed_at is null and expires_at > now()
     order by created_at desc limit 1`,
  );
  const row = rows[0];
  if (!row || row.attempts >= MAX_OTP_ATTEMPTS) return null;
  const bumped = await sql<{ attempts: number }>(
    `update admin_otps set attempts = attempts + 1
     where id = $1 and consumed_at is null and expires_at > now() and attempts < $2
     returning attempts`,
    [row.id, MAX_OTP_ATTEMPTS],
  );
  if (!bumped[0]) return null;
  const secret = await pepper();
  if (!safeEqual(row.code_hash, hashCode(secret, cleaned))) return null;
  // Atomic single-use consumption
  const consumed = await sql<{ id: string }>(
    `update admin_otps set consumed_at = now()
     where id = $1 and consumed_at is null and expires_at > now()
     returning id`,
    [row.id],
  );
  if (!consumed[0]) return null;
  return createAdminSession(OWNER_TELEGRAM_ID, "otp");
}

export async function signOutAdmin(): Promise<void> {
  const sessionId = await parseVerifiedCookieSessionId();
  if (sessionId) {
    await sql("delete from admin_sessions where id = $1", [sessionId]);
  }
  await clearAdminCookie();
}
