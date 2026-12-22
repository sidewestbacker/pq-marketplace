import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { allowRateDb } from "@/lib/rate-limit";
import { isOnlinePlace, normalizePlace } from "@/lib/cities";
import { rememberLocation } from "@/lib/locations";
import { cleanMultiline, cleanText, normalizeTelegramUrl } from "@/lib/validate";
import { walletIsFrozen } from "@/lib/wallets";
import { pqmTiers, tierFor } from "@/lib/pqm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const region = normalizePlace(url.searchParams.get("region") ?? "");
  const city = normalizePlace(url.searchParams.get("city") ?? "");
  const params: unknown[] = [];
  const where = ["true"];
  if (isOnlinePlace(region) || isOnlinePlace(city)) {
    where.push("false");
  }
  if (region && !isOnlinePlace(region)) {
    params.push(region);
    where.push(`lower(g.region) = lower($${params.length})`);
  }
  if (city && !isOnlinePlace(city)) {
    params.push(city);
    where.push(`lower(g.city) = lower($${params.length})`);
  }
  const rows = await sql<{
    id: string;
    name: string;
    description: string;
    region: string;
    city: string;
    telegram_url: string | null;
    country_code?: string | null;
    country_name?: string | null;
    country_flag?: string | null;
    verified: boolean;
    member_count: string;
    listing_count: string;
    creator_pqm: string | number;
  }>(
    `select g.*,
      (select count(*) from sales_group_members m where m.group_id = g.id)::text as member_count,
      (select count(*) from listings l where l.group_id = g.id and l.status = 'active' and l.type = 'physical' and coalesce(l.city, '') <> '' and coalesce(l.region, '') <> '' and lower(l.city) not in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote') and lower(l.region) not in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote'))::text as listing_count,
      (select coalesce(u.pqm_balance, 0) + coalesce(u.pqm_solana, 0) from users u where u.id = g.creator_id) as creator_pqm
     from sales_groups g
     where ${where.join(" and ")}
     order by (select coalesce(u.pqm_balance, 0) + coalesce(u.pqm_solana, 0) from users u where u.id = g.creator_id) desc, g.verified desc, g.created_at desc
     limit 80`,
    params,
  );
  const tiers = await pqmTiers();
  const founderMin = tiers.find((tier) => tier.id === "founder")?.min ?? 100_000;
  return json({
    groups: rows.map((row) => {
      const creatorPqm = Number(row.creator_pqm ?? 0);
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        region: row.region,
        city: row.city,
        telegramUrl: row.telegram_url,
        countryCode: row.country_code ?? null,
        countryName: row.country_name ?? null,
        countryFlag: row.country_flag ?? null,
        verified: Boolean(row.verified),
        memberCount: Number(row.member_count),
        listingCount: Number(row.listing_count),
        creatorPqm,
        creatorTier: tierFor(creatorPqm, tiers).id,
        creatorProgress: Math.min(100, Math.round((creatorPqm / founderMin) * 100)),
      };
    }),
  });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (await walletIsFrozen(user.id)) return json({ error: "wallet_frozen" }, 403);
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);
  const name = cleanText(body.name, 80);
  const description = cleanMultiline(body.description, 800);
  const category = "all";
  const telegramInput = cleanText(body.telegramUrl, 200);
  if (name.length < 2) return json({ error: "invalid_group_name" }, 400);
  const telegramUrl = normalizeTelegramUrl(telegramInput);
  if (telegramUrl === null) return json({ error: "invalid_telegram" }, 400);
  const requestedRegion = normalizePlace(body.region);
  const requestedCity = normalizePlace(body.city);
  if (isOnlinePlace(requestedRegion) || isOnlinePlace(requestedCity)) return json({ error: "location_required" }, 400);
  const place = await rememberLocation(requestedRegion, requestedCity);
  if (!place) return json({ error: "location_required" }, 400);
  if (!(await allowRateDb(`group:${user.id}`, 8, 60 * 60_000))) return json({ error: "rate_limited" }, 429);
  const countryCode = cleanText(body.countryCode, 8).toUpperCase() || null;
  const countryName = cleanText(body.countryName, 64) || null;
  const countryFlag = cleanText(body.countryFlag, 16) || null;
  const id = newId("grp");
  await sql(
    `insert into sales_groups (id, creator_id, name, description, region, city, category, telegram_url, country_code, country_name, country_flag)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [id, user.id, name, description, place.region, place.city, category, telegramUrl || null, countryCode, countryName, countryFlag],
  );
  await sql("insert into sales_group_members (group_id, user_id) values ($1, $2)", [id, user.id]);
  return json({ id });
}
