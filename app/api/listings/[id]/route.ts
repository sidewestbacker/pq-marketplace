import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { readSession, reservedBeyAddress } from "@/lib/auth";
import { sql } from "@/lib/db";
import { LISTING_SELECT, mapListing, type ListingRow } from "@/lib/listings";
import {
  cleanMultiline,
  cleanText,
  isPhotoRef,
  mintForLightningPay,
  normalizeBeyAddress,
  normalizeLightningPay,
} from "@/lib/validate";
import { isOnlinePlace, normalizePlace } from "@/lib/cities";
import { rememberLocation } from "@/lib/locations";

export const dynamic = "force-dynamic";

function parsePriceSats(value: unknown): number | null {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  const normalized = raw.replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (!/^\d+(\.0+)?$/.test(normalized)) return null;
  const priceSats = Number(normalized);
  if (!Number.isInteger(priceSats) || priceSats < 1 || priceSats > 50_000_000) return null;
  return priceSats;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^lst_[a-z0-9_]+$/i.test(id)) return json({ error: "not_found" }, 404);
  const rows = await sql<ListingRow>(`${LISTING_SELECT} where l.id = $1 and l.status <> 'deleted'`, [id]);
  if (!rows[0]) return json({ error: "not_found" }, 404);
  const user = await readSession();
  if (rows[0].status !== "active" && rows[0].seller_id !== user?.id) return json({ error: "not_found" }, 404);
  if ((isOnlinePlace(rows[0].city) || isOnlinePlace(rows[0].region) || rows[0].type !== "physical") && rows[0].seller_id !== user?.id) {
    return json({ error: "not_found" }, 404);
  }
  return json({ listing: await mapListing(rows[0]) });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  const existing = await sql<{ seller_id: string; status: string; region: string | null; city: string | null; lightning_address: string | null; lightning_pay: string | null }>(
    "select seller_id, status, region, city, lightning_address, lightning_pay from listings where id = $1",
    [id],
  );
  if (!existing[0] || existing[0].seller_id !== user.id || existing[0].status === "deleted") {
    return json({ error: "not_found" }, 404);
  }
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);

  if (body.status === "paused" || body.status === "active") {
    if (body.status === "active") {
      const nextRegion = body.region !== undefined ? normalizePlace(body.region) : existing[0].region ?? "";
      const nextCity = body.city !== undefined ? normalizePlace(body.city) : existing[0].city ?? "";
      if (!nextRegion || !nextCity || isOnlinePlace(nextRegion) || isOnlinePlace(nextCity)) {
        return json({ error: "location_required" }, 400);
      }
      if (!existing[0].lightning_address || !existing[0].lightning_pay) return json({ error: "payment_addresses_required" }, 400);
    }
    await sql("update listings set status = $2, type = 'physical', updated_at = now() where id = $1", [id, body.status]);
  }

  const titleSource = body.title !== undefined || body.titlePl !== undefined || body.titleEn !== undefined
    ? cleanText(body.title, 120) || cleanText(body.titlePl, 120) || cleanText(body.titleEn, 120)
    : null;
  if (titleSource !== null && titleSource.length < 3) return json({ error: "invalid_title" }, 400);
  const titlePl = titleSource;
  const descriptionSource = body.description !== undefined || body.descriptionPl !== undefined || body.descriptionEn !== undefined
    ? cleanMultiline(body.description, 2000) || cleanMultiline(body.descriptionPl, 2000) || cleanMultiline(body.descriptionEn, 2000)
    : null;
  if (descriptionSource !== null && descriptionSource.length < 3) return json({ error: "invalid_description" }, 400);
  const priceSats = body.priceSats !== undefined ? parsePriceSats(body.priceSats) : null;
  if (body.priceSats !== undefined && priceSats === null) return json({ error: "invalid_price" }, 400);
  const photoUrl = body.photoUrl !== undefined ? cleanText(body.photoUrl, 450_000) : null;
  if (photoUrl && !isPhotoRef(photoUrl)) return json({ error: "invalid_photo" }, 400);
  const beyProvided = body.ecashAddress !== undefined || body.beyWalletAddress !== undefined || body.lightningAddress !== undefined;
  const payProvided = body.lightningPay !== undefined;
  const lightningAddress = beyProvided ? normalizeBeyAddress(cleanText(body.ecashAddress ?? body.beyWalletAddress ?? body.lightningAddress, 160)) : null;
  if (beyProvided && lightningAddress === null) return json({ error: "invalid_lightning" }, 400);
  const lightningPay = payProvided ? normalizeLightningPay(cleanText(body.lightningPay, 180)) : null;
  if (payProvided && lightningPay === null) return json({ error: "invalid_lightning_pay" }, 400);
  if ((beyProvided || payProvided) && (!(lightningAddress || existing[0].lightning_address) || !(lightningPay || existing[0].lightning_pay))) {
    return json({ error: "payment_addresses_required" }, 400);
  }
  if (reservedBeyAddress(lightningAddress) || reservedBeyAddress(lightningPay)) return json({ error: "reserved_address" }, 409);
  const cashuMint = payProvided ? mintForLightningPay(lightningPay || "") : null;
  const cashuRequest = beyProvided && lightningAddress?.startsWith("npub1") ? lightningAddress : null;
  let region: string | null = null;
  let city: string | null = null;
  if (body.region !== undefined || body.city !== undefined) {
    const requestedRegion = body.region !== undefined ? normalizePlace(body.region) : existing[0].region ?? "";
    const requestedCity = body.city !== undefined ? normalizePlace(body.city) : existing[0].city ?? "";
    if ((body.region !== undefined && cleanText(body.region, 80) && !requestedRegion) || (body.city !== undefined && cleanText(body.city, 80) && !requestedCity)) {
      return json({ error: "invalid_location" }, 400);
    }
    if (isOnlinePlace(requestedRegion) || isOnlinePlace(requestedCity)) return json({ error: "location_required" }, 400);
    const place = await rememberLocation(requestedRegion, requestedCity);
    if (!place) return json({ error: "location_required" }, 400);
    region = place.region;
    city = place.city;
  }

  await sql(
    `update listings set
      title_pl = coalesce($2, title_pl),
      title_en = coalesce($3, title_en),
      description_pl = coalesce($4, description_pl),
      description_en = coalesce($5, description_en),
      price_sats = coalesce($6, price_sats),
      photo_url = coalesce($7, photo_url),
      delivery_note = coalesce($8, delivery_note),
      item_condition = coalesce($9, item_condition),
      location = coalesce($10, location),
      shipping = coalesce($11, shipping),
      turnaround = coalesce($12, turnaround),
      scope = coalesce($13, scope),
      lightning_address = case when $21::boolean then nullif($14, '') else lightning_address end,
      cashu_mint = case when $22::boolean then nullif($15, '') else cashu_mint end,
      cashu_request = case when $23::boolean then nullif($16, '') else cashu_request end,
      city = coalesce($17, city),
      region = coalesce($18, region),
      group_id = case when $19::boolean then $20 else group_id end,
      lightning_pay = case when $24::boolean then nullif($25, '') else lightning_pay end,
      type = 'physical',
      updated_at = now()
     where id = $1`,
    [
      id,
      titlePl,
      body.titleEn !== undefined ? cleanText(body.titleEn, 120) : null,
      descriptionSource,
      body.descriptionEn !== undefined ? cleanMultiline(body.descriptionEn, 2000) || descriptionSource : descriptionSource,
      priceSats,
      photoUrl,
      body.deliveryNote !== undefined ? cleanMultiline(body.deliveryNote, 500) : null,
      body.condition !== undefined ? cleanText(body.condition, 40) : null,
      body.location !== undefined ? cleanText(body.location, 80) : null,
      body.shipping !== undefined ? cleanText(body.shipping, 160) : null,
      body.turnaround !== undefined ? cleanText(body.turnaround, 80) : null,
      body.scope !== undefined ? cleanMultiline(body.scope, 500) : null,
      lightningAddress,
      cashuMint,
      cashuRequest,
      city,
      region,
      body.groupId !== undefined,
      typeof body.groupId === "string" && /^grp_[a-z0-9_]+$/i.test(body.groupId) ? body.groupId : null,
      beyProvided,
      payProvided,
      beyProvided,
      payProvided,
      lightningPay,
    ],
  );
  const rows = await sql<ListingRow>(`${LISTING_SELECT} where l.id = $1`, [id]);
  if (body.meetupLat !== undefined || body.meetupLng !== undefined || body.meetupLabel !== undefined) {
    const rawLat = body.meetupLat !== null && body.meetupLat !== "" && body.meetupLat !== undefined ? Number(body.meetupLat) : null;
    const rawLng = body.meetupLng !== null && body.meetupLng !== "" && body.meetupLng !== undefined ? Number(body.meetupLng) : null;
    const mLat = rawLat !== null && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
    const mLng = rawLng !== null && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : null;
    const mLabel = mLat !== null && mLng !== null ? (cleanText(body.meetupLabel, 180) || null) : null;
    await sql("update listings set meetup_lat = $2, meetup_lng = $3, meetup_label = $4, updated_at = now() where id = $1", [id, mLat, mLng, mLabel]);
  }
  return json({ listing: await mapListing(rows[0]) });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { id } = await context.params;
  const result = await sql<{ id: string }>(
    "update listings set status = 'deleted', updated_at = now() where id = $1 and seller_id = $2 and status <> 'deleted' returning id",
    [id, user.id],
  );
  if (!result[0]) return json({ error: "not_found" }, 404);
  return json({ ok: true });
}
