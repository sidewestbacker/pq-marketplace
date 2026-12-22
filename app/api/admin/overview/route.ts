import { isAdminResponse, json, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { sweepAutoRelease } from "@/lib/escrow";
import { mintPublicStatus } from "@/lib/mint";
import { platformFeeAddress, platformFeePercent } from "@/lib/fees";
import { fiatForSats, getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requirePermission("any");
  if (isAdminResponse(admin)) return admin;
  await sweepAutoRelease();
  const stats = await sql<{
    users: string;
    listings: string;
    groups: string;
    regions: string;
    cities: string;
    locked: string;
    completed: string;
    fees: string;
    disputes: string;
  }>(
    `select
      (select count(*) from users where id <> 'escrow_platform' and is_seed = false)::text as users,
      (select count(*) from listings where status = 'active')::text as listings,
      (select count(*) from sales_groups)::text as groups,
      (select count(distinct region) from locations where region <> 'Online / Zdalnie')::text as regions,
      (select count(*) from locations where city <> 'Online / Zdalnie')::text as cities,
      (select coalesce(sum(price_sats), 0) from escrows where state in ('funded_locked', 'delivered', 'disputed'))::text as locked,
      (select count(*) from orders where status in ('released', 'completed'))::text as completed,
      (select coalesce(sum(amount_sats), 0) from fee_ledger)::text as fees,
      (select count(*) from escrows where state = 'disputed')::text as disputes`,
  );
  const mint = await mintPublicStatus(new URL(request.url).origin);
  const rates = await getRates();
  return json({
    stats: {
      users: Number(stats[0]?.users ?? 0),
      listings: Number(stats[0]?.listings ?? 0),
      groups: Number(stats[0]?.groups ?? 0),
      regions: Number(stats[0]?.regions ?? 0),
      cities: Number(stats[0]?.cities ?? 0),
      lockedSats: Number(stats[0]?.locked ?? 0),
      lockedFiat: fiatForSats(Number(stats[0]?.locked ?? 0), rates),
      completed: Number(stats[0]?.completed ?? 0),
      feeSats: Number(stats[0]?.fees ?? 0),
      feeFiat: fiatForSats(Number(stats[0]?.fees ?? 0), rates),
      disputes: Number(stats[0]?.disputes ?? 0),
    },
    feeAddress: platformFeeAddress(),
    feePercent: platformFeePercent(),
    mint,
  });
}
