import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { ensureEscrow } from "@/lib/escrow";
import { issueEscrowClaim } from "@/lib/mint";
import { sql, withTransaction } from "@/lib/db";
import { newId } from "@/lib/ids";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  const body = await readBody(request).catch(() => null);
  const outputs = Array.isArray(body?.outputs) ? body.outputs as Array<{ amount: number; id: string; B_: string }> : [];
  try {
    const escrow = await ensureEscrow(id);
    const kind = escrow.state === "released" && escrow.seller_id === user.id ? "seller"
      : escrow.state === "refunded" && escrow.buyer_id === user.id ? "refund"
      : null;
    if (!kind) return json({ error: "forbidden" }, 403);
    const amount = kind === "seller" ? Number(escrow.seller_sats) : Number(escrow.price_sats);
    const total = outputs.reduce((sum, output) => sum + Number(output.amount), 0);
    if (total !== amount) return json({ error: "amount_mismatch" }, 400);
    const issued = await withTransaction(async () => {
      const locked = await sql<{ id: string }>(
        "update escrows set payout_status = 'claiming', updated_at = now() where id = $1 and payout_status = 'claimable' returning id",
        [escrow.id],
      );
      if (!locked[0]) throw new Error("already_claimed");
      const origin = new URL(request.url).origin;
      const signatures = await issueEscrowClaim(origin, amount, outputs);
      await sql(
        "insert into escrow_claims (id, escrow_id, user_id, amount_sats, kind) values ($1, $2, $3, $4, $5)",
        [newId("clm"), escrow.id, user.id, amount, kind],
      );
      const claimed = await sql<{ id: string }>(
        "update escrows set payout_status = 'claimed', updated_at = now() where id = $1 and payout_status = 'claiming' returning id",
        [escrow.id],
      );
      if (!claimed[0]) throw new Error("already_claimed");
      return signatures;
    });
    return json(issued);
  } catch (error) {
    const message = error instanceof Error ? error.message : "claim_failed";
    if (message === "already_claimed" || message.includes("escrow_claims") || message.includes("duplicate")) {
      return json({ error: "already_claimed" }, 409);
    }
    return json({ error: message }, 400);
  }
}
