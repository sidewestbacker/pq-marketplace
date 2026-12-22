alter table listings add column if not exists city text;
alter table users add column if not exists default_city text;

create index if not exists listings_city_idx on listings (city);

update listings set city = 'Online / Zdalnie' where id in ('lst_vpn', 'lst_templates', 'lst_ebook', 'lst_icons', 'lst_consult') and (city is null or city = '');
update listings set city = 'Kraków' where id = 'lst_coldcard' and (city is null or city = '');
update listings set city = 'Gdańsk' where id = 'lst_pi' and (city is null or city = '');
update listings set city = 'Wrocław' where id = 'lst_coin' and (city is null or city = '');
update listings set city = 'Poznań' where id = 'lst_keys' and (city is null or city = '');
update listings set city = 'Warszawa' where id in ('lst_audit', 'lst_lightning') and (city is null or city = '');
update listings set city = 'Łódź' where id = 'lst_brand' and (city is null or city = '');
update listings set city = 'Online / Zdalnie' where id = 'lst_consult' and (city is null or city = '');
update listings set city = location where (city is null or city = '') and location is not null and location <> '';
update listings set city = 'Online / Zdalnie' where city is null or city = '';
