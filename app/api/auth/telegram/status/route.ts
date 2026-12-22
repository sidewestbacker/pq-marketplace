import { consumeTelegramLoginNonce, publicUser } from "@/lib/auth";
import { readAdmin } from "@/lib/admin-auth";
import { json, readBody } from "@/lib/http";
import { allowRateDb, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await allowRateDb(`tg-status:${clientKey(request)}`, 80, 10 * 60_000))) return json({ error: "rate_limited" }, 429);
  const body = await readBody(request).catch(() => null);
  const nonce = typeof body?.nonce === "string" ? body.nonce : "";
  const result = await consumeTelegramLoginNonce(nonce);
  if (result === "pending") return json({ pending: true });
  if (!result) return json({ error: "login_expired" }, 401);
  const admin = await readAdmin();
  return json({ user: publicUser(result), needsAccount: false, telegram: true, isAdmin: Boolean(admin), pending: false });
}
