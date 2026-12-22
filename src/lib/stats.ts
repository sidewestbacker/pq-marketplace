import { sql } from "./db";
import { PUBLIC_CITY_LISTING } from "./listings";
import { fiatForSats, getRates } from "./rates";
import { QUALIFY_MIN } from "./pqm";
import type { FiatQuote } from "./money";

export type MarketplaceStats = {
  usersCount: number;
  activeListingsCount: number;
  soldListingsCount: number;
  activeEscrowCount: number;
  totalVolumeSats: number;
  volumeFiat: FiatQuote;
  communitiesCount: number;
  citiesCount: number;
  regionsCount: number;
  solanaWalletsCount: number;
  pqmHoldersCount: number;
};

const ONLINE = `('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено')`;

export async function marketplaceStats(): Promise<MarketplaceStats> {
  const rows = await sql<{
    users_count: string;
    active_listings_count: string;
    sold_listings_count: string;
    active_escrow_count: string;
    total_volume_sats: string;
    communities_count: string;
    cities_count: string;
    regions_count: string;
    solana_wallets_count: string;
    pqm_holders_count: string;
  }>(
    `select
      (select count(*) from users
        where telegram_id is not null
          and is_seed = false
          and coalesce(banned, false) = false
          and id not in ('escrow_platform', 'pqm_treasury', 'fee_admin'))::text as users_count,
      (select count(*) from listings l where ${PUBLIC_CITY_LISTING})::text as active_listings_count,
      (select count(*) from orders where status in ('released', 'completed'))::text as sold_listings_count,
      (select count(*) from escrows where state in ('funded_locked', 'delivered', 'disputed'))::text as active_escrow_count,
      (select coalesce(sum(price_sats), 0) from orders where status in ('released', 'completed'))::text as total_volume_sats,
      (select count(*) from sales_groups)::text as communities_count,
      (select count(distinct lower(city)) from locations
        where coalesce(city, '') <> '' and lower(city) not in ${ONLINE} and lower(region) not in ${ONLINE})::text as cities_count,
      (select count(distinct lower(region)) from locations
        where coalesce(region, '') <> '' and lower(region) not in ${ONLINE})::text as regions_count,
      (select count(*) from users
        where solana_address is not null and solana_address <> ''
          and telegram_id is not null
          and is_seed = false
          and id not in ('escrow_platform', 'pqm_treasury', 'fee_admin'))::text as solana_wallets_count,
      (select count(*) from users
        where id not in ('escrow_platform', 'pqm_treasury', 'fee_admin')
          and is_seed = false
          and coalesce(banned, false) = false
          and (coalesce(pqm_balance, 0) + coalesce(pqm_solana, 0)) >= $1)::text as pqm_holders_count`,
    [QUALIFY_MIN],
  );
  const row = rows[0];
  const totalVolumeSats = Number(row?.total_volume_sats ?? 0);
  const rates = await getRates();
  return {
    usersCount: Number(row?.users_count ?? 0),
    activeListingsCount: Number(row?.active_listings_count ?? 0),
    soldListingsCount: Number(row?.sold_listings_count ?? 0),
    activeEscrowCount: Number(row?.active_escrow_count ?? 0),
    totalVolumeSats,
    volumeFiat: fiatForSats(totalVolumeSats, rates),
    communitiesCount: Number(row?.communities_count ?? 0),
    citiesCount: Number(row?.cities_count ?? 0),
    regionsCount: Number(row?.regions_count ?? 0),
    solanaWalletsCount: Number(row?.solana_wallets_count ?? 0),
    pqmHoldersCount: Number(row?.pqm_holders_count ?? 0),
  };
}
