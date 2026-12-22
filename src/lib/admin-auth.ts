import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cookieSecure } from "./cookie-secure";
import { adminAccessToken, isVerifiedAdminIdentity, OWNER_TELEGRAM_ID } from "./config";
import { sql } from "./db";
import { newId, newSessionId } from "./ids";
import { type SessionUser } from "./auth";
import { botToken } from "./config";
import { notifyUser } from "./telegram";
import { botText, langForTelegramId } from "./bot-copy";

const COOKIE = "pq_admin";
const OTP_TTL_MS = 10 * 60_000;
const SESSION_TTL_MS = 12 * 60 * 60_000;

export type AdminSession = {
  telegramId: string;
  method: "telegram" | "otp" | "token";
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

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function setAdminCookie(sessionId: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, sessionId, {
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

async function createAdminSession(telegramId: string, method: AdminSession["method"]): Promise<AdminSession> {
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
  const jar = await cookies();
  const sessionId = jar.get(COOKIE)?.value;
  if (sessionId && /^[0-9a-f]{64}$/.test(sessionId)) {
    const rows = await sql<{ telegram_id: string; method: AdminSession["method"] }>(
      "select telegram_id, method from admin_sessions where id = $1 and expires_at > now()",
      [sessionId],
    );
    if (rows[0]) return { telegramId: rows[0].telegram_id, method: rows[0].method };
  }
  return null;
}

export async function grantTelegramAdmin(user: SessionUser): Promise<boolean> {
  if (user.kind !== "telegram" || !isVerifiedAdminIdentity(user.telegramId)) return false;
  await createAdminSession(user.telegramId ?? OWNER_TELEGRAM_ID, "telegram");
  return true;
}

export async function issueAdminOtp(): Promise<{ sent: boolean; reason?: string }> {
  if (!botToken()) return { sent: false, reason: "bot_token_missing" };
  const recent = await sql<{ created_at: string }>(
    "select created_at from admin_otps order by created_at desc limit 1",
  );
  if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 60_000) {
    return { sent: false, reason: "otp_cooldown" };
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const secret = await pepper();
  await sql("update admin_otps set consumed_at = now() where consumed_at is null");
  await sql(
    "insert into admin_otps (id, code_hash, expires_at) values ($1, $2, $3)",
    [newId("otp"), hashCode(secret, code), new Date(Date.now() + OTP_TTL_MS).toISOString()],
  );
  const lang = await langForTelegramId(OWNER_TELEGRAM_ID);
  await notifyUser(
    OWNER_TELEGRAM_ID,
    `${botText(lang, "adminOtp")}\n${code}\n${botText(lang, "adminOtpHint")}`,
  );
  return { sent: true };
}

export async function verifyAdminOtp(code: string): Promise<AdminSession | null> {
  const cleaned = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleaned)) return null;
  const rows = await sql<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts from admin_otps
     where consumed_at is null and expires_at > now()
     order by created_at desc limit 1`,
  );
  const row = rows[0];
  if (!row || row.attempts >= 5) return null;
  await sql("update admin_otps set attempts = attempts + 1 where id = $1", [row.id]);
  const secret = await pepper();
  if (!safeEqual(row.code_hash, hashCode(secret, cleaned))) return null;
  await sql("update admin_otps set consumed_at = now() where id = $1", [row.id]);
  return createAdminSession(OWNER_TELEGRAM_ID, "otp");
}

export async function verifyAdminToken(token: string): Promise<AdminSession | null> {
  const expected = adminAccessToken();
  if (!expected || !token) return null;
  const left = createHmac("sha256", "pq-admin-token").update(token).digest();
  const right = createHmac("sha256", "pq-admin-token").update(expected).digest();
  if (!timingSafeEqual(left, right)) return null;
  return createAdminSession(OWNER_TELEGRAM_ID, "token");
}

export async function signOutAdmin(): Promise<void> {
  const jar = await cookies();
  const sessionId = jar.get(COOKIE)?.value;
  if (sessionId && /^[0-9a-f]{64}$/.test(sessionId)) {
    await sql("delete from admin_sessions where id = $1", [sessionId]);
  }
  await clearAdminCookie();
}
