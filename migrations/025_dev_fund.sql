-- Record the 2% Marketplace development share beside the 10% platform fee.
alter table escrows add column if not exists dev_sats integer not null default 0;
alter table escrows add column if not exists dev_lamports text;
alter table fee_ledger add column if not exists kind text;

update fee_ledger set kind = 'platform_fee' where kind is null;

create index if not exists fee_ledger_order_kind_idx on fee_ledger (order_id, kind);
