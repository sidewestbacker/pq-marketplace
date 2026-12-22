import { loginTelegramProfile, publicUser, verifyTelegramLogin } from "@/lib/auth";
import { readAdmin } from "@/lib/admin-auth";
import { botToken } from "@/lib/config";
import { json, readBody } from "@/lib/http";
import { allowRateDb, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await allowRateDb(`tg-widget:${clientKey(request)}`, 20, 10 * 60_000))) return json({ error: "rate_limited" }, 429);
  const token = botToken();
  if (!token) return json({ error: "bot_token_missing" }, 503);
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_telegram_login" }, 400);
  const profile = verifyTelegramLogin(body, token);
  if (!profile) return json({ error: "invalid_telegram_login" }, 401);
  const user = await loginTelegramProfile(profile);
  const admin = await readAdmin();
  return json({ user: publicUser(user), needsAccount: false, telegram: true, isAdmin: Boolean(admin) });
}
