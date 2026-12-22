alter table users add column if not exists evm_address text;
alter table users add column if not exists cake_wallet_address text;
alter table users add column if not exists cake_wallet_chain text;
alter table users add column if not exists auth_provider text not null default 'telegram';

create unique index if not exists users_cake_wallet_address_uidx
  on users (lower(cake_wallet_address))
  where cake_wallet_address is not null;

create table if not exists cake_auth_challenges (
  id text primary key,
  nonce text not null unique,
  chain text not null,
  address text not null,
  message text not null,
  used boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists cake_auth_challenges_expires_idx on cake_auth_challenges (expires_at);
