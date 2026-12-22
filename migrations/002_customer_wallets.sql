alter table users add column if not exists preferred_network text not null default 'evm';
alter table users add column if not exists evm_address text;
alter table users add column if not exists solana_address text;
alter table users add column if not exists evm_key_ciphertext text;
alter table users add column if not exists solana_key_ciphertext text;

create unique index if not exists users_evm_address_uidx on users (evm_address);
create unique index if not exists users_solana_address_uidx on users (solana_address);
