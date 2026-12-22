import { isAdminResponse, json, readBody, requireAdmin } from "@/lib/http";
import { sql } from "@/lib/db";
import { confirmMintPayment, mintPublicStatus } from "@/lib/mint";
import { platformFeeAddress, platformFeePercent } from "@/lib/fees";
import { fiatForSats, getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (isAdminResponse(admin)) return admin;
  const rows = await sql<{
    id: string;
    order_id: string;
    amount_sats: number;
    address: string;
    status: string;
    bolt11: string | null;
    created_at: string;
  }>("select id, order_id, amount_sats, address, status, bolt11, created_at from fee_ledger order by created_at desc limit 80");
  const rates = await getRates();
  const quotes = await sql<{
    id: string;
    amount: number;
    state: string;
    payment_note: string | null;
    user_id: string | null;
  }>(
    `select id, amount, state, payment_note, user_id
     from mint_quotes
     where kind = 'mint' and coalesce(purpose, 'mint') = 'mint' and payment_note is not null and state = 'UNPAID'
     order by payment_submitted_at desc nulls last
     limit 40`,
  );
  return json({
    feeAddress: platformFeeAddress(),
    feePercent: platformFeePercent(),
    mint: await mintPublicStatus(new URL(request.url).origin),
    mintQuotes: quotes.map((row) => ({
      id: row.id,
      amountSats: Number(row.amount),
      fiat: fiatForSats(Number(row.amount), rates),
      state: row.state,
      paymentNote: row.payment_note,
      userId: row.user_id,
    })),
    fees: rows.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      amountSats: Number(row.amount_sats),
      fiat: fiatForSats(Number(row.amount_sats), rates),
      address: row.address,
      status: row.status,
      bolt11: row.bolt11,
      createdAt: row.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  if (body?.action !== "confirm_mint" || typeof body.quoteId !== "string") return json({ error: "unknown_action" }, 400);
  try {
    await confirmMintPayment(body.quoteId);
    return json({ ok: true, state: "PAID" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "quote_unpaid" }, 400);
  }
}
