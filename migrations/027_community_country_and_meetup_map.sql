alter table sales_groups add column if not exists country_code text;
alter table sales_groups add column if not exists country_name text;
alter table sales_groups add column if not exists country_flag text;

alter table listings add column if not exists meetup_lat double precision;
alter table listings add column if not exists meetup_lng double precision;
alter table listings add column if not exists meetup_label text;
