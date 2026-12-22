alter table escrows add column if not exists solana_reference text;

create unique index if not exists escrows_solana_reference_uidx
  on escrows (solana_reference)
  where solana_reference is not null;
