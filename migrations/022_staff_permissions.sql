alter table users add column if not exists staff_role text not null default 'user';

create table if not exists user_permissions (
  user_id text primary key references users(id),
  manage_escrow boolean not null default false,
  manage_listings boolean not null default false,
  manage_communities boolean not null default false,
  view_wallets boolean not null default false,
  manage_wallets boolean not null default false,
  manage_pqm boolean not null default false,
  manage_permissions boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists users_staff_role_idx on users (staff_role);
