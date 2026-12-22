import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { auditAdmin } from "@/lib/admin-audit";
import {
  addAdminNote,
  adminOpenDispute,
  cancelEscrow,
  confirmManualPayment,
  ensureEscrow,
  escrowTimeline,
  markDelivered,
  publicEscrow,
  refundEscrow,
  releaseEscrow,
  retrySolanaPayout,
  sweepAutoRelease,
  type EscrowRow,
} from "@/lib/escrow";
import { fiatForSats, getRates } from "@/lib/rates";
import { solSplitForSats } from "@/lib/payment-verify";
import { cleanMultiline } from "@/lib/validate";

export const dynamic = "force-dynamic";

const STATES = new Set(["awaiting_funding", "payment_submitted", "funded_locked", "delivered", "disputed", "released", "refunded", "cancelled", "canceled"]);

export async function GET(request: Request) {
  const admin = await requirePermission("manage_escrow");
  if (isAdminResponse(admin)) return admin;
  await sweepAutoRelease();
  const url = new URL(request.url);
  const state = (url.searchParams.get("state") ?? "").trim();
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const params: unknown[] = [];
  const where: string[] = [];
  if (state && STATES.has(state)) {
    params.push(state === "canceled" ? "cancelled" : state);
    where.push(`e.state = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`(e.order_id ilike $${params.length} or l.title_pl ilike $${params.length} or l.title_en ilike $${params.length} or coalesce(l.city, '') ilike $${params.length} or b.display_name ilike $${params.length} or s.display_name ilike $${params.length})`);
  }
  const rows = await sql<EscrowRow & { title_pl: string; title_en: string; city: string | null; region: string | null; buyer_name: string; seller_name: string; payment_proof: string | null }>(
    `select e.*, l.title_pl, l.title_en, l.city, l.region, b.display_name as buyer_name, s.display_name as seller_name, o.payment_proof
     from escrows e
     join listings l on l.id = e.listing_id
     join users b on b.id = e.buyer_id
     join users s on s.id = e.seller_id
     join orders o on o.id = e.order_id
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by case when e.state = 'disputed' then 0 else 1 end, e.updated_at desc
     limit 200`,
    params,
  );
  const rates = await getRates();
  const escrows = [];
  for (const row of rows) {
    escrows.push({
      ...publicEscrow(row),
      title: row.title_pl || row.title_en,
      city: row.city,
      region: row.region,
      buyer: row.buyer_name,
      seller: row.seller_name,
      paymentProof: row.payment_proof || row.payment_note || row.funding_ref,
      fiat: fiatForSats(Number(row.price_sats), rates),
      sellerFiat: fiatForSats(Number(row.seller_sats), rates),
      feeFiat: fiatForSats(Number(row.fee_sats), rates),
      devFiat: fiatForSats(Number(row.dev_sats ?? 0), rates),
      ownerFiat: fiatForSats(Number(row.fee_sats) + Number(row.dev_sats ?? 0), rates),
      ...(await solSplitForSats(Number(row.price_sats), Number(row.fee_sats), Number(row.dev_sats ?? 0)).catch(() => null) ?? {}),
      timeline: await escrowTimeline(row.id),
    });
  }
  const { escrowWallets } = await import("@/lib/escrow");
  const { escrowKeyStatus } = await import("@/lib/solana-escrow");
  const { feeWalletAddress, devFundWalletAddress } = await import("@/lib/fee-settlement");
  const { solNativeBalance } = await import("@/lib/chain-balances");
  const wallet = await escrowWallets();
  let balanceSol: string | null = null;
  let balanceFiat: { eur: number; usd: number; pln: number } | null = null;
  try {
    balanceSol = await solNativeBalance(wallet.solanaAddress);
    const sol = Number(balanceSol);
    const [eur, usd, pln] = await Promise.all([
      fetch("https://api.coinbase.com/v2/prices/SOL-EUR/spot").then((res) => res.json() as Promise<{ data?: { amount?: string } }>),
      fetch("https://api.coinbase.com/v2/prices/SOL-USD/spot").then((res) => res.json() as Promise<{ data?: { amount?: string } }>),
      fetch("https://api.coinbase.com/v2/prices/SOL-PLN/spot").then((res) => res.json() as Promise<{ data?: { amount?: string } }>),
    ]);
    const eurPrice = Number(eur.data?.amount);
    const usdPrice = Number(usd.data?.amount);
    const plnPrice = Number(pln.data?.amount);
    if ([sol, eurPrice, usdPrice, plnPrice].every((value) => Number.isFinite(value))) {
      balanceFiat = {
        eur: Math.round(sol * eurPrice * 100) / 100,
        usd: Math.round(sol * usdPrice * 100) / 100,
        pln: Math.round(sol * plnPrice * 100) / 100,
      };
    }
  } catch {
    balanceSol = balanceSol;
  }
  return json({
    escrows,
    console: {
      status: await escrowKeyStatus(),
      address: wallet.solanaAddress,
      balanceSol,
      balanceFiat,
      feeWallet: await feeWalletAddress(),
      devWallet: await devFundWalletAddress(),
    },
  });
}

export async function POST(request: Request) {
  const admin = await requirePermission("manage_escrow");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  const action = typeof body?.action === "string" ? body.action : "";
  const note = cleanMultiline(body?.note, 500);
  if (!/^ord_[a-z0-9_]+$/i.test(orderId)) return json({ error: "not_found" }, 404);
  try {
    const escrow = await ensureEscrow(orderId);
    if (action === "confirm_payment" || action === "confirm_funding") {
      await confirmManualPayment(escrow, admin.userId, true);
      await auditAdmin(admin.actor, "escrow_confirm_funding", orderId, note || escrow.state);
      return json({ ok: true, status: "funded_locked" });
    }
    if (action === "deliver") {
      await markDelivered(escrow, admin.userId ?? admin.actor, note, true);
      await auditAdmin(admin.actor, "escrow_deliver", orderId, note);
      return json({ ok: true, status: "delivered" });
    }
    if (action === "release") {
      await releaseEscrow(escrow, admin.userId, "admin_release");
      await auditAdmin(admin.actor, "escrow_release", orderId, note || `88% seller / 10% fee / 2% development · ${escrow.fee_address}`);
      return json({ ok: true, status: "released" });
    }
    if (action === "refund") {
      await refundEscrow(escrow, admin.userId);
      await auditAdmin(admin.actor, "escrow_refund", orderId, note);
      return json({ ok: true, status: "refunded" });
    }
    if (action === "dispute" || action === "hold") {
      await adminOpenDispute(escrow, admin.userId, note || "Admin hold");
      await auditAdmin(admin.actor, "escrow_dispute", orderId, note);
      return json({ ok: true, status: "disputed" });
    }
    if (action === "cancel") {
      await cancelEscrow(escrow, admin.userId ?? escrow.buyer_id, true);
      await auditAdmin(admin.actor, "escrow_cancel", orderId, note);
      return json({ ok: true, status: "cancelled" });
    }
    if (action === "custom_split") {
      if (escrow.funding_method !== "solana") return json({ error: "invalid_method" }, 400);
      if (escrow.state !== "funded_locked" && escrow.state !== "delivered" && escrow.state !== "disputed") return json({ error: "invalid_status" }, 400);
      const sellerLamports = BigInt(String(body?.sellerLamports ?? "0"));
      const feeLamports = BigInt(String(body?.feeLamports ?? "0"));
      const devLamports = BigInt(String(body?.devLamports ?? "0"));
      const refundLamports = BigInt(String(body?.refundLamports ?? "0"));
      if (sellerLamports < 0n || feeLamports < 0n || devLamports < 0n || refundLamports < 0n) return json({ error: "invalid_amount" }, 400);
      if (sellerLamports + feeLamports + devLamports + refundLamports <= 0n) return json({ error: "invalid_amount" }, 400);
      const locked = await sql<{ id: string }>(
        `update escrows set state = $2, payout_status = 'releasing', updated_at = now()
         where id = $1 and state in ('funded_locked', 'delivered', 'disputed')
         returning id`,
        [escrow.id, refundLamports > 0n && sellerLamports === 0n ? "refunded" : "released"],
      );
      if (!locked[0]) return json({ error: "invalid_status" }, 409);
      const { customSplitSolana } = await import("@/lib/fee-settlement");
      let signature = "";
      try {
        signature = await customSplitSolana(escrow, { sellerLamports, feeLamports, devLamports, refundLamports });
      } catch (error) {
        const message = error instanceof Error ? error.message : "payout_failed";
        await sql("update escrows set payout_status = 'payout_failed', payout_error = $2, updated_at = now() where id = $1", [escrow.id, message.slice(0, 300)]);
        throw error;
      }
      const nextState = refundLamports > 0n && sellerLamports === 0n ? "refunded" : "released";
      await sql("update orders set status = $2, updated_at = now() where id = $1", [orderId, nextState]);
      await auditAdmin(admin.actor, "escrow_custom_split", orderId, note || signature);
      return json({ ok: true, status: refundLamports > 0n && sellerLamports === 0n ? "refunded" : "released", signature, solscan: `https://solscan.io/tx/${signature}` });
    }
    if (action === "retry_payout") {
      const status = await retrySolanaPayout(escrow);
      await auditAdmin(admin.actor, "escrow_retry_payout", orderId, note || status);
      return json({ ok: true, status });
    }
    if (action === "note") {
      await addAdminNote(escrow, admin.userId, note);
      await auditAdmin(admin.actor, "escrow_note", orderId, note);
      return json({ ok: true });
    }
    return json({ error: "unknown_action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "action_failed";
    return json({ error: message }, message === "already_released" || message === "already_refunded" ? 409 : 400);
  }
}
