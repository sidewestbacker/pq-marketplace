import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { displayPlace, isOnlinePlace, normalizePlace, placeKey } from "@/lib/cities";
import { cleanMultiline, cleanText } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requirePermission("manage_communities");
  if (isAdminResponse(admin)) return admin;
  const groups = await sql<{
    id: string;
    name: string;
    description: string;
    region: string;
    city: string;
    telegram_url: string | null;
    verified: boolean;
    member_count: string;
  }>(
    `select g.*, (select count(*) from sales_group_members m where m.group_id = g.id)::text as member_count
     from sales_groups g order by g.created_at desc limit 80`,
  );
  const locations = await sql<{ id: string; region: string; city: string }>(
    "select id, region, city from locations order by region, city limit 200",
  );
  return json({
    groups: groups.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      region: row.region,
      city: row.city,
      telegramUrl: row.telegram_url,
      verified: row.verified,
      memberCount: Number(row.member_count),
    })),
    locations: locations.filter((place) => !isOnlinePlace(place.city) && !isOnlinePlace(place.region)),
  });
}

export async function PATCH(request: Request) {
  const admin = await requirePermission("manage_communities");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);

  if (body.kind === "group") {
    const id = typeof body.id === "string" ? body.id : "";
    if (!/^grp_[a-z0-9_]+$/i.test(id)) return json({ error: "not_found" }, 404);
    if (body.delete === true) {
      await sql("update listings set group_id = null where group_id = $1", [id]);
      await sql("delete from sales_group_posts where group_id = $1", [id]);
      await sql("delete from sales_group_members where group_id = $1", [id]);
      await sql("delete from sales_groups where id = $1", [id]);
      return json({ ok: true });
    }
    const name = body.name !== undefined ? cleanText(body.name, 80) : null;
    const description = body.description !== undefined ? cleanMultiline(body.description, 800) : null;
    const region = body.region !== undefined ? normalizePlace(body.region) : null;
    const city = body.city !== undefined ? normalizePlace(body.city) : null;
    if (name !== null && name.length < 2) return json({ error: "invalid_group_name" }, 400);
    await sql(
      `update sales_groups set
        name = coalesce($2, name),
        description = coalesce($3, description),
        region = coalesce($4, region),
        city = coalesce($5, city),
        verified = coalesce($6, verified)
       where id = $1`,
      [id, name, description, region, city, typeof body.verified === "boolean" ? body.verified : null],
    );
    return json({ ok: true });
  }

  if (body.kind === "location") {
    const id = typeof body.id === "string" ? body.id : "";
    const current = await sql<{ id: string; region: string; city: string }>("select id, region, city from locations where id = $1", [id]);
    if (!current[0]) return json({ error: "not_found" }, 404);
    if (body.delete === true) {
      await sql("delete from locations where id = $1", [id]);
      return json({ ok: true });
    }
    const region = body.region !== undefined ? displayPlace(normalizePlace(body.region)) : current[0].region;
    const city = body.city !== undefined ? displayPlace(normalizePlace(body.city)) : current[0].city;
    if (!region || !city) return json({ error: "invalid_location" }, 400);
    if (body.mergeInto === "string" || typeof body.mergeId === "string") {
      const target = await sql<{ region: string; city: string }>("select region, city from locations where id = $1", [String(body.mergeId)]);
      if (!target[0]) return json({ error: "not_found" }, 404);
      await sql("update listings set region = $1, city = $2 where lower(region) = lower($3) and lower(city) = lower($4)", [
        target[0].region,
        target[0].city,
        current[0].region,
        current[0].city,
      ]);
      await sql("update sales_groups set region = $1, city = $2 where lower(region) = lower($3) and lower(city) = lower($4)", [
        target[0].region,
        target[0].city,
        current[0].region,
        current[0].city,
      ]);
      await sql(
        "update users set default_region = $1, default_city = $2 where lower(coalesce(default_region, '')) = lower($3) and lower(coalesce(default_city, '')) = lower($4)",
        [target[0].region, target[0].city, current[0].region, current[0].city],
      );
      await sql("delete from locations where id = $1", [id]);
      return json({ ok: true });
    }
    await sql("update locations set region = $2, city = $3, region_key = $4, city_key = $5 where id = $1", [
      id,
      region,
      city,
      placeKey(region),
      placeKey(city),
    ]);
    await sql("update listings set region = $2, city = $3 where lower(region) = lower($4) and lower(city) = lower($5)", [
      region,
      city,
      current[0].region,
      current[0].city,
    ]);
    await sql("update sales_groups set region = $1, city = $2 where lower(region) = lower($3) and lower(city) = lower($4)", [
      region,
      city,
      current[0].region,
      current[0].city,
    ]);
    return json({ ok: true });
  }

  return json({ error: "unknown_action" }, 400);
}
