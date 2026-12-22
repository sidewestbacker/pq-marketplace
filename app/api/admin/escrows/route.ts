import { isAdminResponse, json, readBody, requireAdmin } from "@/lib/http";
import { sql } from "@/lib/db";
import { confirmManualPayment, ensureEscrow, escrowTimeline, publicEscrow, refundEscrow, releaseEscrow, sweepAutoRelease, type EscrowRow } from "@/lib/escrow";
import { fiatForSats, getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdmin();
  if (isAdminResponse(admin)) return admin;
  await sweepAutoRelease();
  const rows = await sql<EscrowRow & { title_pl: string; buyer_name: string; seller_name: string }>(
    `select e.*, l.title_pl, b.display_name as buyer_name, s.display_name as seller_name
     from escrows e
     join listings l on l.id = e.listing_id
     join users b on b.id = e.buyer_id
     join users s on s.id = e.seller_id
     order by case when e.state = 'disputed' then 0 else 1 end,
              case when (coalesce(b.pqm_balance,0)+coalesce(b.pqm_solana,0)) >= 100000
                     or (coalesce(s.pqm_balance,0)+coalesce(s.pqm_solana,0)) >= 100000 then 0 else 1 end,
              e.updated_at desc
     limit 80`,
  );
  const fees = await sql<{ total: string; paid: string }>(
    `select coalesce(sum(amount_sats), 0)::text as total,
            coalesce(sum(case when status = 'paid' then amount_sats else 0 end), 0)::text as paid
     from fee_ledger`,
  );
  const rates = await getRates();
  const escrows = [];
  for (const row of rows) {
    escrows.push({
      ...publicEscrow(row),
      title: row.title_pl,
      buyer: row.buyer_name,
      seller: row.seller_name,
      fiat: fiatForSats(Number(row.price_sats), rates),
      sellerFiat: fiatForSats(Number(row.seller_sats), rates),
      feeFiat: fiatForSats(Number(row.fee_sats), rates),
      timeline: await escrowTimeline(row.id),
    });
  }
  return json({
    escrows,
    fees: {
      totalSats: Number(fees[0]?.total ?? 0),
      paidSats: Number(fees[0]?.paid ?? 0),
      totalFiat: fiatForSats(Number(fees[0]?.total ?? 0), rates),
      paidFiat: fiatForSats(Number(fees[0]?.paid ?? 0), rates),
    },
  });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  const action = typeof body?.action === "string" ? body.action : "";
  if (!/^ord_[a-z0-9_]+$/i.test(orderId)) return json({ error: "not_found" }, 404);
  try {
    const escrow = await ensureEscrow(orderId);
    if (action === "confirm_payment") {
      await confirmManualPayment(escrow, null, true);
      return json({ ok: true, status: "funded_locked" });
    }
    if (action === "release") {
      await releaseEscrow(escrow, null, "admin_release");
      return json({ ok: true, status: "released" });
    }
    if (action === "refund") {
      await refundEscrow(escrow, null);
      return json({ ok: true, status: "refunded" });
    }
    return json({ error: "unknown_action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "action_failed";
    return json({ error: message }, message === "already_released" || message === "already_refunded" ? 409 : 400);
  }
}
