import { sql } from "./db";
import { newId } from "./ids";
import { ONLINE_PLACE, displayPlace, isOnlinePlace, normalizePlace, placeKey } from "./cities";

export type Place = { region: string; city: string };

export async function rememberLocation(regionInput: unknown, cityInput: unknown): Promise<Place | null> {
  if (isOnlinePlace(regionInput) || isOnlinePlace(cityInput)) return null;
  const region = normalizePlace(regionInput);
  const city = normalizePlace(cityInput);
  if (!region || !city || region === ONLINE_PLACE || city === ONLINE_PLACE) return null;

  const regionKey = placeKey(region);
  const existingRegion = await sql<{ region: string }>(
    "select region from locations where region_key = $1 order by created_at asc limit 1",
    [regionKey],
  );
  const canonicalRegion = existingRegion[0]?.region ?? displayPlace(region);
  const cityKey = placeKey(city);
  const existing = await sql<Place>(
    "select region, city from locations where region_key = $1 and city_key = $2",
    [placeKey(canonicalRegion), cityKey],
  );
  if (existing[0]) return existing[0];

  const canonicalCity = displayPlace(city);
  await upsertLocation(canonicalRegion, canonicalCity);
  const saved = await sql<Place>(
    "select region, city from locations where region_key = $1 and city_key = $2",
    [placeKey(canonicalRegion), placeKey(canonicalCity)],
  );
  return saved[0] ?? { region: canonicalRegion, city: canonicalCity };
}

async function upsertLocation(region: string, city: string): Promise<void> {
  await sql(
    `insert into locations (id, region, city, region_key, city_key)
     values ($1, $2, $3, $4, $5)
     on conflict (region_key, city_key) do nothing`,
    [newId("loc"), region, city, placeKey(region), placeKey(city)],
  );
}

export async function locationDirectory() {
  const regions = await sql<{ name: string; count: string }>(
    `select coalesce(l.region, d.region) as name,
            count(l.id)::text as count
     from (
       select distinct region from locations
       union
       select distinct region from listings where status = 'active' and type = 'physical' and region is not null and region <> '' and city is not null and city <> ''
     ) d
     left join listings l on l.status = 'active' and l.type = 'physical' and lower(l.region) = lower(d.region)
     group by coalesce(l.region, d.region)
     order by count(l.id) desc, coalesce(l.region, d.region) asc`,
  );
  const cities = await sql<{ region: string; name: string; count: string }>(
    `select coalesce(l.region, d.region) as region,
            coalesce(l.city, d.city) as name,
            count(l.id)::text as count
     from (
       select region, city from locations
       union
       select region, city from listings
       where status = 'active' and type = 'physical' and region is not null and city is not null and region <> '' and city <> ''
     ) d
     left join listings l
       on l.status = 'active'
      and l.type = 'physical'
      and lower(l.region) = lower(d.region)
      and lower(l.city) = lower(d.city)
     group by coalesce(l.region, d.region), coalesce(l.city, d.city)
     order by count(l.id) desc, coalesce(l.city, d.city) asc`,
  );
  return {
    regions: regions
      .filter((row) => row.name && !isOnlinePlace(row.name))
      .map((row) => ({ name: row.name, count: Number(row.count) })),
    cities: cities
      .filter((row) => row.name && row.region && !isOnlinePlace(row.name) && !isOnlinePlace(row.region))
      .map((row) => ({ region: row.region, name: row.name, count: Number(row.count) })),
  };
}
