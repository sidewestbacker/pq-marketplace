import { startTelegramLogin } from "@/lib/auth";
import { botToken } from "@/lib/config";
import { json } from "@/lib/http";
import { allowRateDb, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await allowRateDb(`tg-start:${clientKey(request)}`, 12, 10 * 60_000))) return json({ error: "rate_limited" }, 429);
  if (!botToken()) return json({ error: "bot_token_missing" }, 503);
  const started = await startTelegramLogin();
  return json(started);
}
