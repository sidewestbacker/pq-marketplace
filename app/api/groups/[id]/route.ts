import { readSession } from "@/lib/auth";
import { json } from "@/lib/http";
import { sql } from "@/lib/db";
import { LISTING_SELECT, PUBLIC_CITY_LISTING, mapListing, type ListingRow } from "@/lib/listings";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^grp_[a-z0-9_]+$/i.test(id)) return json({ error: "not_found" }, 404);
  const groups = await sql<{
    id: string;
    creator_id: string;
    name: string;
    description: string;
    region: string;
    city: string;
    telegram_url: string | null;
    country_code?: string | null;
    country_name?: string | null;
    country_flag?: string | null;
  }>("select * from sales_groups where id = $1", [id]);
  const group = groups[0];
  if (!group) return json({ error: "not_found" }, 404);
  const user = await readSession();
  const members = await sql<{ count: string }>("select count(*)::text as count from sales_group_members where group_id = $1", [id]);
  const joined = user
    ? await sql<{ user_id: string }>("select user_id from sales_group_members where group_id = $1 and user_id = $2", [id, user.id])
    : [];
  const listings = [];
  const rows = await sql<ListingRow>(`${LISTING_SELECT} where l.group_id = $1 and ${PUBLIC_CITY_LISTING} order by l.created_at desc limit 40`, [id]);
  for (const row of rows) listings.push(await mapListing(row));
  const posts = await sql<{ id: string; body: string; created_at: string; display_name: string }>(
    `select p.id, p.body, p.created_at, u.display_name
     from sales_group_posts p join users u on u.id = p.author_id
     where p.group_id = $1 order by p.created_at desc limit 30`,
    [id],
  );
  return json({
    group: {
      id: group.id,
      name: group.name,
      description: group.description,
      region: group.region,
      city: group.city,
      telegramUrl: group.telegram_url,
      countryCode: group.country_code ?? null,
      countryName: group.country_name ?? null,
      countryFlag: group.country_flag ?? null,
      memberCount: Number(members[0]?.count ?? 0),
      joined: Boolean(joined[0]),
      creatorId: group.creator_id,
    },
    listings,
    posts: posts.map((post) => ({ id: post.id, body: post.body, createdAt: post.created_at, author: post.display_name })),
  });
}
