import { sql } from "./db";
import { fiatForSats, getRates } from "./rates";

export type ListingRow = {
  id: string;
  seller_id: string;
  type: string;
  category: string;
  title_pl: string;
  title_en: string;
  description_pl: string;
  description_en: string;
  price_sats: number;
  photo_url: string | null;
  status: string;
  delivery_note: string | null;
  item_condition: string | null;
  location: string | null;
  city: string | null;
  region: string | null;
  shipping: string | null;
  turnaround: string | null;
  scope: string | null;
  lightning_address: string | null;
  lightning_pay: string | null;
  cashu_mint: string | null;
  cashu_request: string | null;
  payment_uri: string | null;
  group_id: string | null;
  meetup_lat?: number | null;
  meetup_lng?: number | null;
  meetup_label?: string | null;
  group_name: string | null;
  featured: boolean;
  seller_pqm: string | number | null;
  created_at: string;
  seller_name: string;
  seller_username: string | null;
  rating: string | null;
  review_count: string | null;
};

export const LISTING_SELECT = `
  select l.*, u.display_name as seller_name, u.username as seller_username,
    g.name as group_name,
    (select round(avg(r.rating)::numeric, 1) from reviews r where r.seller_id = l.seller_id) as rating,
    (select count(*) from reviews r where r.seller_id = l.seller_id) as review_count,
    (coalesce(u.pqm_balance, 0) + coalesce(u.pqm_solana, 0)) as seller_pqm
  from listings l
  join users u on u.id = l.seller_id
  left join sales_groups g on g.id = l.group_id
`;

export const PUBLIC_CITY_LISTING = `
  l.status = 'active'
  and l.type = 'physical'
  and coalesce(l.city, '') <> ''
  and coalesce(l.region, '') <> ''
  and lower(l.city) not in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено')
  and lower(l.region) not in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено')
`;

export async function mapListing(row: ListingRow) {
  const rates = await getRates();
  const { pqmTiers, tierFor } = await import("./pqm");
  const sellerPqm = Number(row.seller_pqm ?? 0);
  const tiers = await pqmTiers();
  const tier = tierFor(sellerPqm, tiers).id;
  const founderMin = tiers.find((item) => item.id === "founder")?.min ?? 100_000;
  return {
    id: row.id,
    sellerId: row.seller_id,
    titlePl: row.title_pl,
    titleEn: row.title_en,
    descriptionPl: row.description_pl,
    descriptionEn: row.description_en,
    priceSats: Number(row.price_sats),
    fiat: fiatForSats(Number(row.price_sats), rates),
    photoUrl: row.photo_url,
    status: row.status,
    city: row.city,
    region: row.region,
    shipping: row.shipping,
    lightningAddress: row.lightning_address,
    lightningPay: row.lightning_pay ?? null,
    cashuMint: row.cashu_mint,
    cashuRequest: row.cashu_request,
    paymentUri: row.payment_uri,
    groupId: row.group_id,
    groupName: row.group_name,
    meetupLat: row.meetup_lat !== null && row.meetup_lat !== undefined ? Number(row.meetup_lat) : null,
    meetupLng: row.meetup_lng !== null && row.meetup_lng !== undefined ? Number(row.meetup_lng) : null,
    meetupLabel: row.meetup_label ?? null,
    featured: Boolean(row.featured) || tier === "founder" || tier === "council" || tier === "sovereign",
    createdAt: row.created_at,
    seller: {
      id: row.seller_id,
      name: row.seller_name,
      username: row.seller_username,
      rating: row.rating ? Number(row.rating) : null,
      reviewCount: row.review_count ? Number(row.review_count) : 0,
      pqm: sellerPqm,
      tier,
      founderMin,
      progress: Math.min(100, Math.round((sellerPqm / founderMin) * 100)),
    },
  };
}

export async function getListingRow(id: string): Promise<ListingRow | null> {
  const rows = await sql<ListingRow>(`${LISTING_SELECT} where l.id = $1`, [id]);
  return rows[0] ?? null;
}
