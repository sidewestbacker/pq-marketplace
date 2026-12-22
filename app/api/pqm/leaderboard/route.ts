import { json } from "@/lib/http";
import { sql } from "@/lib/db";
import { readSession } from "@/lib/auth";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { refreshOnchainPqm } from "@/lib/chain-balances";
import { participation, pqmTiers, QUALIFY_MIN, tierFor } from "@/lib/pqm";
import { fiatForSats, getRates } from "@/lib/rates";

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

type GroupRankRow = {
  id: string;
  name: string;
  city: string;
  region: string;
  country_code: string | null;
  country_name: string | null;
  country_flag: string | null;
  telegram_url: string | null;
  active_listings: string | number;
  member_count: string | number;
  completed_orders: string | number;
  volume_sats: string | number;
};

type UserVolumeRow = {
  id: string;
  display_name: string;
  username: string | null;
  default_city: string | null;
  default_region: string | null;
  order_count: string | number;
  volume_sats: string | number;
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
  const [tiers, rates] = await Promise.all([pqmTiers(), getRates()]);
  const founderMin = tiers.find((tier) => tier.id === "founder")?.min ?? QUALIFY_MIN;

  const [holderRows, groupRows, userVolumeRows] = await Promise.all([
    sql<HolderRow>(
      `select u.id, u.display_name, u.username, u.default_city, u.default_region,
              u.pqm_balance, u.pqm_solana, ${TOTAL} as total
       from users u
       where u.id not in ('escrow_platform', 'pqm_treasury') and u.is_seed = false and coalesce(u.banned, false) = false
         and ${TOTAL} >= $1
       order by ${TOTAL} desc, u.created_at asc
       limit 100`,
      [founderMin],
    ),
    sql<GroupRankRow>(
      `select g.id, g.name, g.city, g.region,
              g.country_code, g.country_name, g.country_flag,
              g.telegram_url,
              coalesce(lc.active_listings, 0) as active_listings,
              coalesce(mc.member_count, 0) as member_count,
              coalesce(ov.completed_orders, 0) as completed_orders,
              coalesce(ov.volume_sats, 0) as volume_sats
       from sales_groups g
       left join (
         select group_id, count(*)::int as active_listings
         from listings
         where group_id is not null and status = 'active'
         group by group_id
       ) lc on lc.group_id = g.id
       left join (
         select group_id, count(*)::int as member_count
         from sales_group_members
         group by group_id
       ) mc on mc.group_id = g.id
       left join (
         select l.group_id,
                count(o.id)::int as completed_orders,
                coalesce(sum(o.price_sats), 0)::bigint as volume_sats
         from orders o
         join listings l on l.id = o.listing_id
         where l.group_id is not null
           and o.status in ('completed', 'released')
         group by l.group_id
       ) ov on ov.group_id = g.id
       order by coalesce(ov.volume_sats, 0) desc, coalesce(ov.completed_orders, 0) desc, coalesce(lc.active_listings, 0) desc, coalesce(mc.member_count, 0) desc, g.created_at asc
       limit 50`,
    ),
    sql<UserVolumeRow>(
      `with user_orders as (
         select seller_id as user_id, price_sats
         from orders
         where status in ('completed', 'released')
         union all
         select buyer_id as user_id, price_sats
         from orders
         where status in ('completed', 'released')
       ),
       agg as (
         select user_id,
                count(*)::int as order_count,
                coalesce(sum(price_sats), 0)::bigint as volume_sats
         from user_orders
         group by user_id
       )
       select u.id, u.display_name, u.username, u.default_city, u.default_region,
              a.order_count, a.volume_sats
       from agg a
       join users u on u.id = a.user_id
       where u.id not in ('escrow_platform', 'pqm_treasury')
         and u.is_seed = false
         and coalesce(u.banned, false) = false
         and a.volume_sats > 0
       order by a.volume_sats desc, a.order_count desc, u.created_at asc
       limit 50`,
    ),
  ]);

  const holders = holderRows.map((row, index) => {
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

  const topGroups = groupRows.map((row, index) => {
    const volumeSats = Number(row.volume_sats ?? 0);
    return {
      rank: index + 1,
      id: row.id,
      name: row.name,
      city: row.city,
      region: row.region,
      countryCode: row.country_code,
      countryName: row.country_name,
      countryFlag: row.country_flag,
      telegramUrl: row.telegram_url,
      activeListings: Number(row.active_listings ?? 0),
      memberCount: Number(row.member_count ?? 0),
      completedOrders: Number(row.completed_orders ?? 0),
      volumeSats,
      fiat: fiatForSats(volumeSats, rates),
    };
  });

  const topUsers = userVolumeRows.map((row, index) => {
    const volumeSats = Number(row.volume_sats ?? 0);
    return {
      rank: index + 1,
      id: row.id,
      displayName: row.display_name,
      username: row.username,
      city: row.default_city,
      region: row.default_region,
      orderCount: Number(row.order_count ?? 0),
      volumeSats,
      fiat: fiatForSats(volumeSats, rates),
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

  return json({
    topGroups,
    topUsers,
    holders,
    me,
    founderMin,
    empty: holders.length === 0,
  });
}
