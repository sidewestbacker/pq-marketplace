alter table users add column if not exists pqm_arbitrum bigint not null default 0;
alter table users add column if not exists pqm_solana bigint not null default 0;

update pqm_settings
set value = '[{"id":"standard","min":0},{"id":"founder","min":100000},{"id":"council","min":500000},{"id":"sovereign","min":1000000}]',
    updated_at = now()
where key = 'tiers';

insert into pqm_settings (key, value) values
  ('arbitrum_contract', ''),
  ('solana_mint', '')
on conflict (key) do nothing;
