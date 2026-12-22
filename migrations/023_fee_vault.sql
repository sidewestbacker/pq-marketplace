alter table fee_ledger add column if not exists rail text;
alter table fee_ledger add column if not exists destination text;
alter table fee_ledger add column if not exists proof text;
alter table fee_ledger add column if not exists sol_amount text;
alter table fee_ledger add column if not exists settled_at timestamptz;

alter table escrows add column if not exists solana_funding_mode text;
alter table escrows add column if not exists seller_lamports text;
alter table escrows add column if not exists fee_lamports text;
alter table escrows add column if not exists payout_tx text;
alter table escrows add column if not exists payout_error text;
alter table escrows add column if not exists fee_tx text;

create table if not exists fee_vault (
  id text primary key,
  cashu_sats bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into fee_vault (id, cashu_sats)
values ('admin', 0)
on conflict (id) do nothing;

create table if not exists fee_vault_ledger (
  id text primary key,
  order_id text,
  delta_sats bigint not null,
  balance_after bigint not null,
  kind text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists fee_ledger_created_idx on fee_ledger (created_at desc);
