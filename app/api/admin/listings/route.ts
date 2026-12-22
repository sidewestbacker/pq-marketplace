import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { LISTING_SELECT, mapListing, type ListingRow } from "@/lib/listings";
import { cleanText } from "@/lib/validate";
import { isOnlinePlace } from "@/lib/cities";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requirePermission("manage_listings");
  if (isAdminResponse(admin)) return admin;
  const q = cleanText(new URL(request.url).searchParams.get("q"), 80);
  const params: unknown[] = [];
  let where = "l.status <> 'deleted'";
  if (q) {
    params.push(`%${q}%`);
    where += ` and (l.title_pl ilike $1 or l.title_en ilike $1 or l.city ilike $1 or l.region ilike $1 or u.display_name ilike $1)`;
  }
  const rows = await sql<ListingRow>(`${LISTING_SELECT} where ${where} order by l.featured desc, l.created_at desc limit 80`, params);
  const listings = [];
  for (const row of rows) listings.push(await mapListing(row));
  return json({ listings });
}

export async function PATCH(request: Request) {
  const admin = await requirePermission("manage_listings");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^lst_[a-z0-9_]+$/i.test(id)) return json({ error: "not_found" }, 404);
  if (body?.status === "paused" || body?.status === "active") {
    if (body.status === "active") {
      const current = await sql<{ city: string | null; region: string | null }>(
        "select city, region from listings where id = $1 and status <> 'deleted'",
        [id],
      );
      if (!current[0]?.city || !current[0]?.region || isOnlinePlace(current[0].city) || isOnlinePlace(current[0].region)) {
        return json({ error: "location_required" }, 400);
      }
    }
    await sql("update listings set status = $2, type = 'physical', updated_at = now() where id = $1 and status <> 'deleted'", [id, body.status]);
  }
  if (typeof body?.featured === "boolean") {
    await sql("update listings set featured = $2, updated_at = now() where id = $1 and status <> 'deleted'", [id, body.featured]);
  }
  if (body?.delete === true) {
    await sql("update listings set status = 'deleted', updated_at = now() where id = $1", [id]);
  }
  const rows = await sql<ListingRow>(`${LISTING_SELECT} where l.id = $1`, [id]);
  if (!rows[0]) return json({ error: "not_found" }, 404);
  return json({ listing: await mapListing(rows[0]) });
}
