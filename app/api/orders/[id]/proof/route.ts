import { requireUser, isResponse, json, PayloadTooLargeError, readBody } from "@/lib/http";
import { ensureEscrow, fundEscrow } from "@/lib/escrow";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { cleanText } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { sql } = await import("@/lib/db");
  const frozen = await sql<{ wallet_frozen: boolean }>("select wallet_frozen from users where id = $1", [user.id]);
  if (frozen[0]?.wallet_frozen) return json({ error: "wallet_frozen" }, 403);
  const { id } = await context.params;
  if (!/^ord_[a-z0-9_]+$/i.test(id)) return json({ error: "not_found" }, 404);
  if (!(await allowRateDb(`order-proof:${user.id}:${id}`, 5, 10 * 60_000))) return json({ error: "rate_limited" }, 429);
  if (!(await allowRateDb(`order-proof-ip:${clientKey(request)}`, 20, 10 * 60_000))) return json({ error: "rate_limited" }, 429);

  let body: Record<string, unknown>;
  try {
    body = await readBody(request, 16 * 1024);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return json({ error: "payload_too_large" }, 413);
    return json({ error: "invalid_body" }, 400);
  }

  const method =
    body?.method === "cashu" || body?.method === "solana" || body?.method === "lightning" || body?.method === "bey" || body?.method === "manual" || body?.method === "xmr" || body?.method === "btc" || body?.method === "cake_pay"
      ? body.method
      : "";
  if (!method) return json({ error: "invalid_method" }, 400);
  const proof = cleanText(body?.proof, 8000);
  if (proof.length < 8) return json({ error: "invalid_proof" }, 400);
  try {
    const escrow = await ensureEscrow(id);
    await fundEscrow(escrow, user.id, method, proof);
    const status = method === "cashu" || method === "solana" ? "funded_locked" : "payment_submitted";
    const proofStatus = method === "cashu" ? "verified_cashu" : method === "solana" ? "verified_onchain" : "pending_verification";
    return json({ ok: true, status, proofStatus });
  } catch (error) {
    const message = error instanceof Error ? error.message : "fund_failed";
    const status = message === "forbidden" ? 403 : message === "not_found" ? 404 : message === "quote_issued" || message === "proof_reused" ? 409 : 400;
    return json({ error: message }, status);
  }
}
