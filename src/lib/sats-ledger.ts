import { sql } from "./db";
import { newId } from "./ids";

export async function adjustSats(userId: string, delta: number, actor: string, kind: string, counterparty?: string, note?: string) {
  if (!Number.isInteger(delta) || delta === 0) throw new Error("invalid_amount");
  const rows = await sql<{ sats_balance: string | number }>("select sats_balance from users where id = $1", [userId]);
  if (!rows[0]) throw new Error("not_found");
  const next = Number(rows[0].sats_balance) + delta;
  if (next < 0) throw new Error("insufficient_sats");
  await sql("update users set sats_balance = $2 where id = $1", [userId, next]);
  await sql(
    `insert into sats_ledger (id, user_id, delta, balance_after, kind, counterparty, note, actor)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [newId("sat"), userId, delta, next, kind, counterparty ?? null, note ?? null, actor],
  );
  return next;
}

export async function transferSats(fromId: string, toId: string, amount: number, actor: string) {
  await adjustSats(fromId, -amount, actor, "transfer", toId);
  return adjustSats(toId, amount, actor, "transfer", fromId);
}
