import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { LISTING_SELECT, PUBLIC_CITY_LISTING, mapListing, type ListingRow } from "@/lib/listings";
import { publishListing, storedAppUrl } from "@/lib/telegram";
import { allowRateDb } from "@/lib/rate-limit";
import { walletIsFrozen } from "@/lib/wallets";
import { reservedBeyAddress } from "@/lib/auth";
import { isOnlinePlace, normalizePlace } from "@/lib/cities";
import { locationDirectory, rememberLocation } from "@/lib/locations";
import {
  cleanMultiline,
  cleanText,
  isPhotoRef,
  mintForLightningPay,
  normalizeBeyAddress,
  normalizeLightningPay,
} from "@/lib/validate";

export const dynamic = "force-dynamic";

function parsePriceSats(value: unknown): number | null {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  const normalized = raw.replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (!/^\d+(\.0+)?$/.test(normalized)) return null;
  const priceSats = Number(normalized);
  if (!Number.isInteger(priceSats) || priceSats < 1 || priceSats > 50_000_000) return null;
  return priceSats;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const min = Number(url.searchParams.get("min") ?? "");
  const max = Number(url.searchParams.get("max") ?? "");
  const sort = url.searchParams.get("sort") ?? "new";
  const mine = url.searchParams.get("mine") === "1";
  const city = normalizePlace(url.searchParams.get("city") ?? "");
  const region = normalizePlace(url.searchParams.get("region") ?? "");
  const groupId = url.searchParams.get("group") ?? "";

  const where = [PUBLIC_CITY_LISTING];
  const params: unknown[] = [];
  if (mine) {
    const user = await requireUser();
    if (isResponse(user)) return user;
    where.length = 0;
    where.push("l.seller_id = $1");
    where.push("l.status <> 'deleted'");
    params.push(user.id);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`(l.title_pl ilike $${params.length} or l.title_en ilike $${params.length} or l.description_pl ilike $${params.length} or l.description_en ilike $${params.length} or l.city ilike $${params.length} or l.region ilike $${params.length} or l.location ilike $${params.length})`);
  }
  if (Number.isFinite(min) && min > 0) {
    params.push(Math.floor(min));
    where.push(`l.price_sats >= $${params.length}`);
  }
  if (Number.isFinite(max) && max > 0) {
    params.push(Math.floor(max));
    where.push(`l.price_sats <= $${params.length}`);
  }
  if (isOnlinePlace(region) || isOnlinePlace(city)) {
    where.push("false");
  }
  if (region && !isOnlinePlace(region)) {
    params.push(region);
    where.push(`lower(l.region) = lower($${params.length})`);
  }
  if (city && !isOnlinePlace(city)) {
    params.push(city);
    where.push(`lower(l.city) = lower($${params.length})`);
  }
  if (/^grp_[a-z0-9_]+$/i.test(groupId)) {
    params.push(groupId);
    where.push(`l.group_id = $${params.length}`);
  }
  const order =
    sort === "price_asc"
      ? "(coalesce(u.pqm_balance,0) + coalesce(u.pqm_solana,0)) desc, l.featured desc, l.price_sats asc"
      : sort === "price_desc"
        ? "(coalesce(u.pqm_balance,0) + coalesce(u.pqm_solana,0)) desc, l.featured desc, l.price_sats desc"
        : "(coalesce(u.pqm_balance,0) + coalesce(u.pqm_solana,0)) desc, l.featured desc, l.created_at desc";
  const rows = await sql<ListingRow>(
    `${LISTING_SELECT} where ${where.join(" and ")} order by ${order} limit 60`,
    params,
  );
  const listings = [];
  for (const row of rows) listings.push(await mapListing(row));
  const directory = await locationDirectory();
  return json({
    listings,
    regions: directory.regions,
    cities: directory.cities,
  });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (await walletIsFrozen(user.id)) return json({ error: "wallet_frozen" }, 403);
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);

  const type = "physical";
  const category = "general";
  const singleTitle = cleanText(body.title, 120);
  const singleDesc = cleanMultiline(body.description, 2000);
  const titlePl = singleTitle || cleanText(body.titlePl, 120) || cleanText(body.titleEn, 120);
  const titleEn = singleTitle || cleanText(body.titleEn, 120) || titlePl;
  const descriptionPl = singleDesc || cleanMultiline(body.descriptionPl, 2000) || cleanMultiline(body.descriptionEn, 2000);
  const descriptionEn = singleDesc || cleanMultiline(body.descriptionEn, 2000) || descriptionPl;
  const rawLat = body.meetupLat !== undefined && body.meetupLat !== null && body.meetupLat !== "" ? Number(body.meetupLat) : null;
  const rawLng = body.meetupLng !== undefined && body.meetupLng !== null && body.meetupLng !== "" ? Number(body.meetupLng) : null;
  const meetupLat = rawLat !== null && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
  const meetupLng = rawLng !== null && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : null;
  const meetupLabel = meetupLat !== null && meetupLng !== null ? (cleanText(body.meetupLabel, 180) || null) : null;
  const priceSats = parsePriceSats(body.priceSats);
  const photoUrl = cleanText(body.photoUrl, 450_000);
  if (titlePl.length < 3) return json({ error: "invalid_title" }, 400);
  if (descriptionPl.length < 3) return json({ error: "invalid_description" }, 400);
  if (priceSats === null) return json({ error: "invalid_price" }, 400);
  if (photoUrl && !isPhotoRef(photoUrl)) return json({ error: "invalid_photo" }, 400);
  const requestedRegion = normalizePlace(body.region);
  const requestedCity = normalizePlace(body.city);
  if ((cleanText(body.region, 80) && !requestedRegion) || (cleanText(body.city, 80) && !requestedCity)) {
    return json({ error: "invalid_location" }, 400);
  }
  if (isOnlinePlace(requestedRegion) || isOnlinePlace(requestedCity)) return json({ error: "location_required" }, 400);
  const place = await rememberLocation(
    requestedRegion || user.defaultRegion || "",
    requestedCity || user.defaultCity || "",
  );
  if (!place) return json({ error: "location_required" }, 400);

  const lightningAddress = normalizeBeyAddress(cleanText(body.ecashAddress ?? body.beyWalletAddress ?? body.lightningAddress, 160) || user.lightningAddress || "");
  const lightningPay = normalizeLightningPay(cleanText(body.lightningPay, 180) || user.lightningPay || "");
  const cashuMint = mintForLightningPay(lightningPay || "");
  const cashuRequest = lightningAddress?.startsWith("npub1") ? lightningAddress : "";
  const paymentUri = cleanText(body.paymentUri, 2000);
  if (lightningAddress === null) return json({ error: "invalid_lightning" }, 400);
  if (lightningPay === null) return json({ error: "invalid_lightning_pay" }, 400);
  if (!lightningAddress || !lightningPay) return json({ error: "payment_addresses_required" }, 400);
  if (reservedBeyAddress(lightningAddress) || reservedBeyAddress(lightningPay)) return json({ error: "reserved_address" }, 409);
  if (paymentUri && !/^(lightning:)?(lnbc|lnurl|ln)[a-z0-9]+$/i.test(paymentUri) && !/^lightning:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(paymentUri)) {
    return json({ error: "invalid_payment_uri" }, 400);
  }

  const groupId = typeof body.groupId === "string" && /^grp_[a-z0-9_]+$/i.test(body.groupId) ? body.groupId : null;
  let groupName: string | null = null;
  if (groupId) {
    const group = await sql<{ id: string; name: string }>("select id, name from sales_groups where id = $1", [groupId]);
    if (!group[0]) return json({ error: "not_found" }, 404);
    groupName = group[0].name;
  }
  if (!(await allowRateDb(`listing:${user.id}`, 12, 60 * 60_000))) return json({ error: "rate_limited" }, 429);
  const id = newId("lst");
  await sql(
    `insert into listings (
      id, seller_id, type, category, title_pl, title_en, description_pl, description_en, price_sats, photo_url,
      delivery_note, item_condition, location, shipping, turnaround, scope,
      lightning_address, cashu_mint, cashu_request, payment_uri, auto_post, city, region, group_id, lightning_pay,
      meetup_lat, meetup_lng, meetup_label
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
      $11,$12,$13,$14,$15,$16,
      $17,$18,$19,$20,$21,$22,$23,$24,$25,
      $26,$27,$28
    )`,
    [
      id,
      user.id,
      type,
      category,
      titlePl,
      titleEn,
      descriptionPl,
      descriptionEn,
      priceSats,
      photoUrl || null,
      cleanMultiline(body.deliveryNote, 500) || null,
      cleanText(body.condition, 40) || null,
      cleanText(body.location, 80) || null,
      cleanText(body.shipping, 160) || null,
      cleanText(body.turnaround, 80) || null,
      cleanMultiline(body.scope, 500) || null,
      lightningAddress || null,
      cashuMint || null,
      cashuRequest || null,
      paymentUri || null,
      body.autoPost !== false,
      place.city,
      place.region,
      groupId,
      lightningPay,
      meetupLat,
      meetupLng,
      meetupLabel,
    ],
  );

  let posted = false;
  const appUrl = await storedAppUrl();
  if (body.autoPost !== false && appUrl.startsWith("https://") && (await allowRateDb("group-post", 20, 60 * 60_000))) {
    posted = await publishListing({
      id,
      title_pl: titlePl,
      description_pl: descriptionPl,
      price_sats: priceSats,
      photo_url: photoUrl.startsWith("https://") ? photoUrl : null,
      city: place.city,
      region: place.region,
      group_name: groupName,
      appUrl,
    });
  }

  const rows = await sql<ListingRow>(`${LISTING_SELECT} where l.id = $1`, [id]);
  return json({ listing: await mapListing(rows[0]), posted });
}
