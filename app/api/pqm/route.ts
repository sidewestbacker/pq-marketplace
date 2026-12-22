import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { participation, transferPqm } from "@/lib/pqm";
import { refreshOnchainPqm } from "@/lib/chain-balances";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const rows = await sql<{ solana_address: string | null; wallet_frozen: boolean; sats_balance: string | number }>(
    "select solana_address, wallet_frozen, sats_balance from users where id = $1",
    [user.id],
  );
  await refreshOnchainPqm(user.id, rows[0]?.solana_address ?? null).catch(() => 0);
  return json({
    ...(await participation(user.id)),
    frozen: Boolean(rows[0]?.wallet_frozen),
    satsBalance: Number(rows[0]?.sats_balance ?? 0),
  });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const frozen = await sql<{ wallet_frozen: boolean }>("select wallet_frozen from users where id = $1", [user.id]);
  if (frozen[0]?.wallet_frozen) return json({ error: "wallet_frozen" }, 403);
  const body = await readBody(request).catch(() => null);
  const toUserId = typeof body?.toUserId === "string" ? body.toUserId : "";
  const amount = Number(body?.amount);
  if (!toUserId || !Number.isInteger(amount) || amount <= 0) return json({ error: "invalid_amount" }, 400);
  try {
    await transferPqm(user.id, toUserId, amount, user.id);
    return json({ ok: true, ...(await participation(user.id)) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "transfer_failed" }, 400);
  }
}
