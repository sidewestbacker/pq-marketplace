import { requireUser, isResponse, json, PayloadTooLargeError, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { mintQuoteState, submitMintPayment } from "@/lib/mint";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  const owned = await sql<{ user_id: string | null }>("select user_id from mint_quotes where id = $1", [id]);
  if (!owned[0] || owned[0].user_id !== user.id) return json({ error: "not_found" }, 404);
  const quote = await mintQuoteState(id);
  if (!quote) return json({ error: "not_found" }, 404);
  return json(quote);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await readBody(request, 8 * 1024);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return json({ error: "payload_too_large" }, 413);
    return json({ error: "invalid_body" }, 400);
  }
  try {
    await submitMintPayment(id, user.id, typeof body?.reference === "string" ? body.reference : "");
    return json({ ok: true, state: "UNPAID" });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "invalid_proof" }, 400);
  }
}
