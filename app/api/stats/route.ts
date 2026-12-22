import { json } from "@/lib/http";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { marketplaceStats } from "@/lib/stats";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await allowRateDb(`stats:${clientKey(request)}`, 60, 60_000))) {
    return json({ error: "rate_limited" }, 429);
  }
  return json({ stats: await marketplaceStats() });
}
