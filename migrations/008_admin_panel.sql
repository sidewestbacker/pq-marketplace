alter table users add column if not exists banned boolean not null default false;
alter table users add column if not exists verified boolean not null default false;
alter table listings add column if not exists featured boolean not null default false;
alter table sales_groups add column if not exists verified boolean not null default false;

create table if not exists app_secrets (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists admin_otps (
  id text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists admin_sessions (
  id text primary key,
  telegram_id text not null,
  method text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_sessions_exp_idx on admin_sessions (expires_at);
create index if not exists listings_featured_idx on listings (featured, created_at desc);
