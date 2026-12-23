import { requireUser, isResponse, json, PayloadTooLargeError, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { cleanMultiline } from "@/lib/validate";
import {
  cancelEscrow,
  confirmManualPayment,
  ensureEscrow,
  markDelivered,
  openDispute,
  refundEscrow,
  releaseEscrow,
} from "@/lib/escrow";
import { resolveStaff, staffCan } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  let body: Record<string, unknown> | null = null;
  try {
    body = await readBody(request, 16 * 1024);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return json({ error: "payload_too_large" }, 413);
    return json({ error: "invalid_body" }, 400);
  }
  const action = typeof body?.action === "string" ? body.action : "";
  const orders = await sql<{ id: string; buyer_id: string; seller_id: string; listing_id: string; status: string }>(
    "select id, buyer_id, seller_id, listing_id, status from orders where id = $1",
    [id],
  );
  const order = orders[0];
  if (!order) return json({ error: "not_found" }, 404);
  const staff = await resolveStaff();
  const admin = Boolean(staff && staffCan(staff, "manage_escrow"));
  if (order.buyer_id !== user.id && order.seller_id !== user.id && !admin) return json({ error: "not_found" }, 404);

  try {
    const escrow = await ensureEscrow(order.id);
    if (action === "cancel") {
      await cancelEscrow(escrow, user.id);
      return json({ ok: true, status: "cancelled" });
    }
    if (action === "confirm_manual_payment") {
      await confirmManualPayment(escrow, user.id, admin, {
        confirmedReceiptInWallet: body?.confirmedReceiptInWallet === true,
        verificationNote: cleanMultiline(body?.note, 300),
      });
      return json({ ok: true, status: "funded_locked", proofStatus: "verified_manual" });
    }
    if (action === "deliver" || action === "confirm_payment") {
      await markDelivered(escrow, user.id, cleanMultiline(body?.note, 500));
      return json({ ok: true, status: "delivered" });
    }
    if (action === "release" || action === "confirm_delivery") {
      if (escrow.buyer_id !== user.id) return json({ error: "forbidden" }, 403);
      if (escrow.state !== "delivered") return json({ error: "invalid_status" }, 400);
      await releaseEscrow(escrow, user.id, "buyer_release");
      return json({ ok: true, status: "released" });
    }
    if (action === "dispute") {
      await openDispute(escrow, user.id, cleanMultiline(body?.reason, 500) || "Dispute");
      return json({ ok: true, status: "disputed" });
    }
    if (action === "admin_release") {
      if (!admin) return json({ error: "forbidden" }, 403);
      await releaseEscrow(escrow, user.id, "admin_release");
      return json({ ok: true, status: "released" });
    }
    if (action === "admin_refund") {
      if (!admin) return json({ error: "forbidden" }, 403);
      await refundEscrow(escrow, user.id);
      return json({ ok: true, status: "refunded" });
    }
    if (action === "review") {
      if (order.buyer_id !== user.id || (order.status !== "released" && order.status !== "completed")) {
        return json({ error: "forbidden" }, 403);
      }
      const rating = Number(body?.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: "invalid_rating" }, 400);
      const comment = cleanMultiline(body?.comment, 400);
      try {
        await sql(
          `insert into reviews (id, order_id, listing_id, seller_id, buyer_id, rating, comment)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [newId("rev"), order.id, order.listing_id, order.seller_id, order.buyer_id, rating, comment || null],
        );
      } catch {
        return json({ error: "already_reviewed" }, 409);
      }
      return json({ ok: true });
    }
    return json({ error: "unknown_action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "action_failed";
    const status = message === "forbidden" ? 403 : message === "already_released" || message === "already_refunded" ? 409 : 400;
    return json({ error: message }, status);
  }
}
