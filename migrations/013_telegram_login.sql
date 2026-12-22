create table if not exists telegram_logins (
  id text primary key,
  nonce_hash text not null unique,
  code_hash text unique,
  telegram_id text,
  user_id text references users(id),
  status text not null default 'pending',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists telegram_logins_expiry_idx on telegram_logins (expires_at, status);
