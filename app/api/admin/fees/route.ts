import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { confirmMintPayment, mintPublicStatus } from "@/lib/mint";
import { devFundPercent, platformFeeAddress, platformFeePercent } from "@/lib/fees";
import { fiatForSats, getRates } from "@/lib/rates";
import { claimCashuFeeVault, feeVaultSummary, saveAdminSolanaAddress } from "@/lib/fee-settlement";
import { auditAdmin } from "@/lib/admin-audit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requirePermission("super");
  if (isAdminResponse(admin)) return admin;
  const rows = await sql<{
    id: string;
    order_id: string;
    amount_sats: number;
    address: string;
    status: string;
    bolt11: string | null;
    rail: string | null;
    destination: string | null;
    proof: string | null;
    sol_amount: string | null;
    kind: string | null;
    created_at: string;
  }>("select id, order_id, amount_sats, address, status, bolt11, rail, destination, proof, sol_amount, kind, created_at from fee_ledger order by created_at desc limit 160");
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
  const vault = await feeVaultSummary();
  return json({
    feeAddress: platformFeeAddress(),
    feePercent: platformFeePercent(),
    devPercent: devFundPercent(),
    vault,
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
      rail: row.rail || "bey",
      destination: row.destination || row.address,
      proof: row.proof || row.bolt11,
      solAmount: row.sol_amount,
      kind: row.kind || "platform_fee",
      createdAt: row.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const admin = await requirePermission("super");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  if (body?.action === "set_admin_solana" && typeof body.address === "string") {
    try {
      const address = await saveAdminSolanaAddress(body.address);
      await auditAdmin(admin.actor, "admin_solana_address", address, "Fee destination");
      return json({ ok: true, address });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "invalid_destination" }, 400);
    }
  }
  if (body?.action === "claim_cashu_fees") {
    try {
      const claimed = await claimCashuFeeVault(admin.actor);
      await auditAdmin(admin.actor, "claim_cashu_fees", "fee_vault", String(claimed.claimedSats));
      return json({ ok: true, ...claimed });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "claim_failed" }, 400);
    }
  }
  if (body?.action !== "confirm_mint" || typeof body.quoteId !== "string") return json({ error: "unknown_action" }, 400);
  try {
    await confirmMintPayment(body.quoteId);
    return json({ ok: true, state: "PAID" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "quote_unpaid" }, 400);
  }
}
