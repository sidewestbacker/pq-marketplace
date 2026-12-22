alter table users add column if not exists wallet_frozen boolean not null default false;
alter table users add column if not exists sats_balance bigint not null default 0;
alter table users add column if not exists pqm_balance bigint not null default 0;
alter table users add column if not exists pqm_onchain bigint not null default 0;

insert into users (id, display_name, is_demo, is_seed)
values ('pqm_treasury', 'PQM Treasury', false, false)
on conflict (id) do nothing;

create table if not exists pqm_ledger (
  id text primary key,
  user_id text not null,
  delta bigint not null,
  balance_after bigint not null,
  kind text not null,
  counterparty text,
  note text,
  actor text,
  created_at timestamptz not null default now()
);

create table if not exists sats_ledger (
  id text primary key,
  user_id text not null,
  delta bigint not null,
  balance_after bigint not null,
  kind text not null,
  counterparty text,
  note text,
  actor text,
  created_at timestamptz not null default now()
);

create table if not exists admin_audit (
  id text primary key,
  actor text not null,
  action text not null,
  target text,
  detail text,
  created_at timestamptz not null default now()
);

create table if not exists pqm_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into pqm_settings (key, value) values
  ('tiers', '[{"id":"member","min":0},{"id":"trader","min":10000},{"id":"founder","min":100000},{"id":"council","min":500000}]'),
  ('founder_fee_percent', '5'),
  ('erc20', ''),
  ('spl', '')
on conflict (key) do nothing;

create index if not exists pqm_ledger_user_idx on pqm_ledger (user_id, created_at desc);
create index if not exists sats_ledger_user_idx on sats_ledger (user_id, created_at desc);
create index if not exists admin_audit_idx on admin_audit (created_at desc);
