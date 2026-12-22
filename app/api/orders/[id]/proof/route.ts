import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { ensureEscrow, fundEscrow } from "@/lib/escrow";
import { cleanText } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { sql } = await import("@/lib/db");
  const frozen = await sql<{ wallet_frozen: boolean }>("select wallet_frozen from users where id = $1", [user.id]);
  if (frozen[0]?.wallet_frozen) return json({ error: "wallet_frozen" }, 403);
  const { id } = await context.params;
  const body = await readBody(request).catch(() => null);
  const method =
    body?.method === "cashu" || body?.method === "solana" || body?.method === "lightning" || body?.method === "bey" || body?.method === "manual" || body?.method === "xmr" || body?.method === "btc" || body?.method === "cake_pay"
      ? body.method
      : body?.method === "evm"
        ? ""
        : "bey";
  if (!method) return json({ error: "invalid_method" }, 400);
  const proof = cleanText(body?.proof, 8000);
  if (method !== "manual" && proof.length < 4) return json({ error: "invalid_proof" }, 400);
  try {
    const escrow = await ensureEscrow(id);
    await fundEscrow(escrow, user.id, method, proof);
    const status = method === "cashu" || method === "solana" ? "funded_locked" : "payment_submitted";
    return json({ ok: true, status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "fund_failed";
    const status = message === "forbidden" ? 403 : message === "not_found" ? 404 : message === "quote_issued" || message === "proof_reused" ? 409 : 400;
    return json({ error: message }, status);
  }
}
