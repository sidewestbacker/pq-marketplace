import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { allowRateDb } from "@/lib/rate-limit";
import { cleanMultiline } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  const body = await readBody(request).catch(() => null);
  const text = cleanMultiline(body?.body, 500);
  if (text.length < 2) return json({ error: "invalid_post" }, 400);
  const member = await sql<{ user_id: string }>(
    "select user_id from sales_group_members where group_id = $1 and user_id = $2",
    [id, user.id],
  );
  if (!member[0]) return json({ error: "join_required" }, 403);
  if (!(await allowRateDb(`group-post:${user.id}`, 20, 60 * 60_000))) return json({ error: "rate_limited" }, 429);
  const postId = newId("pst");
  await sql("insert into sales_group_posts (id, group_id, author_id, body) values ($1, $2, $3, $4)", [postId, id, user.id, text]);
  return json({ id: postId });
}
