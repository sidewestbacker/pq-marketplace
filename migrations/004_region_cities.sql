alter table listings add column if not exists region text;
alter table users add column if not exists default_region text;

create table if not exists locations (
  id text primary key,
  region text not null,
  city text not null,
  region_key text not null,
  city_key text not null,
  created_at timestamptz not null default now(),
  unique (region_key, city_key)
);

create index if not exists listings_region_idx on listings (region);
create index if not exists locations_region_idx on locations (region_key);

update listings set city = 'Online / Zdalnie', region = 'Online / Zdalnie'
  where id in ('lst_vpn', 'lst_templates', 'lst_ebook', 'lst_icons', 'lst_consult');
update listings set city = 'Warszawa', region = 'Polska'
  where id in ('lst_audit', 'lst_lightning');
update listings set city = 'Kraków', region = 'Polska', location = 'Kraków'
  where id = 'lst_coldcard';
update listings set city = 'Berlin', region = 'Niemcy', location = 'Berlin'
  where id = 'lst_pi';
update listings set city = 'Austin', region = 'USA', location = 'Austin'
  where id = 'lst_coin';
update listings set city = 'Dubaj', region = 'ZEA', location = 'Dubaj'
  where id = 'lst_keys';
update listings set city = 'Tokio', region = 'Japonia'
  where id = 'lst_brand';

update listings set region = 'Online / Zdalnie'
  where (region is null or region = '') and city = 'Online / Zdalnie';
update listings set region = 'Polska'
  where (region is null or region = '')
    and city in ('Warszawa', 'Kraków', 'Wrocław', 'Gdańsk', 'Poznań', 'Katowice', 'Łódź', 'Szczecin', 'Lublin');
update listings set region = city
  where (region is null or region = '') and city is not null and city <> '';
update listings set city = 'Online / Zdalnie', region = 'Online / Zdalnie'
  where city is null or city = '';

update users set default_region = 'Online / Zdalnie'
  where default_city = 'Online / Zdalnie' and (default_region is null or default_region = '');
update users set default_region = 'Polska'
  where (default_region is null or default_region = '')
    and default_city in ('Warszawa', 'Kraków', 'Wrocław', 'Gdańsk', 'Poznań', 'Katowice', 'Łódź', 'Szczecin', 'Lublin');
update users set default_region = default_city
  where (default_region is null or default_region = '') and default_city is not null and default_city <> '';

insert into locations (id, region, city, region_key, city_key)
select
  'loc_' || md5(lower(region) || '|' || lower(city)),
  region,
  city,
  lower(region),
  lower(city)
from listings
where region is not null and region <> '' and city is not null and city <> ''
group by region, city
on conflict (region_key, city_key) do nothing;
