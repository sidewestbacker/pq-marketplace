alter table listings alter column type set default 'physical';
alter table listings alter column category set default 'general';

update listings
set type = 'physical'
where type <> 'physical';

update listings
set status = 'paused', updated_at = now()
where status = 'active'
  and (
    city is null or region is null or city = '' or region = ''
    or lower(city) in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено')
    or lower(region) in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено')
  );

update users
set default_city = null, default_region = null
where lower(coalesce(default_city, '')) in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено')
   or lower(coalesce(default_region, '')) in ('online / zdalnie', 'online / remote', 'online', 'zdalnie', 'remote', 'онлайн / удалённо', 'онлайн / удаленно', 'онлайн / віддалено', 'онлайн', 'удалённо', 'удаленно', 'віддалено');
