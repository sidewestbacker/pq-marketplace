alter table escrows add column if not exists escrow_solana_address text;
alter table escrows add column if not exists refund_tx text;
