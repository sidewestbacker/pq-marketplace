import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  const body = await readBody(request).catch(() => null);
  const action = body?.action === "leave" ? "leave" : "join";
  const groups = await sql<{ id: string }>("select id from sales_groups where id = $1", [id]);
  if (!groups[0]) return json({ error: "not_found" }, 404);
  if (action === "leave") {
    await sql("delete from sales_group_members where group_id = $1 and user_id = $2", [id, user.id]);
  } else {
    await sql(
      `insert into sales_group_members (group_id, user_id) values ($1, $2) on conflict do nothing`,
      [id, user.id],
    );
  }
  const members = await sql<{ count: string }>("select count(*)::text as count from sales_group_members where group_id = $1", [id]);
  return json({ ok: true, joined: action === "join", memberCount: Number(members[0]?.count ?? 0) });
}
