import { json } from "@/lib/http";
import { sql } from "@/lib/db";
import { readSession } from "@/lib/auth";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { refreshOnchainPqm } from "@/lib/chain-balances";
import { participation, pqmTiers, QUALIFY_MIN, tierFor } from "@/lib/pqm";

export const dynamic = "force-dynamic";

const TOTAL = "(coalesce(u.pqm_balance, 0) + coalesce(u.pqm_solana, 0))";

type HolderRow = {
  id: string;
  display_name: string;
  username: string | null;
  default_city: string | null;
  default_region: string | null;
  pqm_balance: string | number;
  pqm_solana: string | number;
  total: string | number;
};

async function refreshOwnHolding(sessionId: string) {
  const rows = await sql<{ id: string; solana_address: string | null }>(
    "select id, solana_address from users where id = $1",
    [sessionId],
  );
  const row = rows[0];
  if (!row) return;
  await refreshOnchainPqm(row.id, row.solana_address).catch(() => 0);
}

export async function GET(request: Request) {
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  const session = await readSession();
  if (refresh && session) {
    if (!(await allowRateDb(`pqm-refresh:${session.id}`, 6, 60_000))) return json({ error: "rate_limited" }, 429);
    if (!(await allowRateDb(`pqm-refresh-ip:${clientKey(request)}`, 12, 60_000))) return json({ error: "rate_limited" }, 429);
    await refreshOwnHolding(session.id);
  }
  const tiers = await pqmTiers();
  const founderMin = tiers.find((tier) => tier.id === "founder")?.min ?? QUALIFY_MIN;
  const rows = await sql<HolderRow>(
    `select u.id, u.display_name, u.username, u.default_city, u.default_region,
            u.pqm_balance, u.pqm_solana, ${TOTAL} as total
     from users u
     where u.id not in ('escrow_platform', 'pqm_treasury') and u.is_seed = false and coalesce(u.banned, false) = false
       and ${TOTAL} >= $1
     order by ${TOTAL} desc, u.created_at asc
     limit 100`,
    [founderMin],
  );
  const holders = rows.map((row, index) => {
    const total = Number(row.total);
    const rank = index + 1;
    return {
      rank,
      id: row.id,
      displayName: row.display_name,
      username: row.username,
      city: row.default_city,
      region: row.default_region,
      tier: tierFor(total, tiers).id,
      topTen: rank <= 10,
      total,
      internal: Number(row.pqm_balance),
      solana: Number(row.pqm_solana),
    };
  });

  let me = null;
  if (session) {
    const status = await participation(session.id);
    const ranked = holders.find((holder) => holder.id === session.id);
    let rank = ranked?.rank ?? null;
    if (!rank && status.qualified) {
      const ahead = await sql<{ n: string }>(
        `select count(*)::text as n from users u
         where u.id not in ('escrow_platform', 'pqm_treasury') and u.is_seed = false and coalesce(u.banned, false) = false
           and ${TOTAL} > $1`,
        [status.balance],
      );
      rank = Number(ahead[0]?.n ?? 0) + 1;
    }
    me = {
      rank,
      qualified: status.qualified,
      remaining: status.remaining,
      total: status.balance,
      internal: status.internal,
      solana: status.solana,
      tier: status.tier,
      progress: status.progress,
      founderMin,
    };
  }

  return json({ holders, me, founderMin, empty: holders.length === 0 });
}
