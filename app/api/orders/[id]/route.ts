import { requireUser, isResponse, json } from "@/lib/http";
import { sql } from "@/lib/db";
import { mapOrder, ORDER_SELECT, type OrderRow } from "@/lib/orders";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  if (!/^ord_[a-z0-9_]+$/i.test(id)) return json({ error: "not_found" }, 404);
  const rows = await sql<OrderRow>(
    `${ORDER_SELECT} where o.id = $1 and (o.buyer_id = $2 or o.seller_id = $2)`,
    [id, user.id],
  );
  if (!rows[0]) return json({ error: "not_found" }, 404);
  return json({ order: mapOrder(rows[0], user.id) });
}
