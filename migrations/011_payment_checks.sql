alter table escrows add column if not exists evm_wei text;
alter table escrows add column if not exists solana_lamports bigint;

create unique index if not exists escrows_funding_ref_uidx
  on escrows (funding_ref)
  where funding_ref is not null;
