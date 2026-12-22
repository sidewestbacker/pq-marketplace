import { consumeTelegramLoginCode, publicUser } from "@/lib/auth";
import { readAdmin } from "@/lib/admin-auth";
import { json, readBody } from "@/lib/http";
import { allowRateDb, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await allowRateDb(`tg-callback:${clientKey(request)}`, 20, 10 * 60_000))) return json({ error: "rate_limited" }, 429);
  const body = await readBody(request).catch(() => null);
  const code = typeof body?.code === "string" ? body.code : "";
  const user = await consumeTelegramLoginCode(code);
  if (!user) return json({ error: "login_expired" }, 401);
  const admin = await readAdmin();
  return json({ user: publicUser(user), needsAccount: false, telegram: true, isAdmin: Boolean(admin) });
}
