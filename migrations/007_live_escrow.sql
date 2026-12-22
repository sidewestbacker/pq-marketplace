create table if not exists sales_groups (
  id text primary key,
  creator_id text not null references users(id),
  name text not null,
  description text not null,
  region text not null,
  city text not null,
  category text not null default 'all',
  telegram_url text,
  created_at timestamptz not null default now()
);

create table if not exists sales_group_members (
  group_id text not null references sales_groups(id),
  user_id text not null references users(id),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists sales_group_posts (
  id text primary key,
  group_id text not null references sales_groups(id),
  author_id text not null references users(id),
  body text not null,
  created_at timestamptz not null default now()
);

alter table listings add column if not exists group_id text references sales_groups(id);

create table if not exists escrows (
  id text primary key,
  order_id text not null unique references orders(id),
  listing_id text not null references listings(id),
  buyer_id text not null references users(id),
  seller_id text not null references users(id),
  state text not null,
  price_sats integer not null,
  seller_sats integer not null,
  fee_sats integer not null,
  fee_percent integer not null,
  fee_address text not null,
  funding_method text,
  funding_ref text,
  delivery_note text,
  dispute_reason text,
  disputed_by text,
  delivered_at timestamptz,
  auto_release_at timestamptz,
  released_at timestamptz,
  refunded_at timestamptz,
  payout_status text,
  fee_status text not null default 'pending',
  fee_bolt11 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists escrow_events (
  id text primary key,
  escrow_id text not null references escrows(id),
  actor_id text,
  action text not null,
  from_state text,
  to_state text not null,
  detail text,
  created_at timestamptz not null default now()
);

create table if not exists fee_ledger (
  id text primary key,
  order_id text not null references orders(id),
  escrow_id text not null references escrows(id),
  amount_sats integer not null,
  address text not null,
  status text not null,
  bolt11 text,
  created_at timestamptz not null default now()
);

create table if not exists mint_state (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists mint_quotes (
  id text primary key,
  kind text not null,
  amount integer not null,
  fee_reserve integer not null default 0,
  request text,
  payment_hash text,
  state text not null,
  expiry bigint not null,
  escrow_id text,
  created_at timestamptz not null default now()
);

create table if not exists mint_proofs (
  y text primary key,
  amount integer not null,
  keyset_id text not null,
  secret_hash text not null,
  state text not null,
  escrow_id text,
  created_at timestamptz not null default now()
);

create table if not exists mint_promises (
  blinded text primary key,
  amount integer not null,
  keyset_id text not null,
  signature text not null,
  created_at timestamptz not null default now()
);

create table if not exists escrow_claims (
  id text primary key,
  escrow_id text not null references escrows(id),
  user_id text not null references users(id),
  amount_sats integer not null,
  kind text not null,
  created_at timestamptz not null default now(),
  unique (escrow_id, kind)
);

create index if not exists sales_groups_place_idx on sales_groups (region, city);
create index if not exists sales_group_posts_idx on sales_group_posts (group_id, created_at desc);
create index if not exists listings_group_idx on listings (group_id);
create index if not exists escrows_state_idx on escrows (state, auto_release_at);
create index if not exists escrow_events_idx on escrow_events (escrow_id, created_at);
create index if not exists mint_proofs_escrow_idx on mint_proofs (escrow_id, state);

delete from reviews
 where buyer_id in (select id from users where is_seed = true)
    or seller_id in (select id from users where is_seed = true)
    or listing_id in (select id from listings where seller_id in (select id from users where is_seed = true))
    or order_id like 'ord_seed_%';

delete from orders
 where buyer_id in (select id from users where is_seed = true)
    or seller_id in (select id from users where is_seed = true)
    or listing_id in (select id from listings where seller_id in (select id from users where is_seed = true))
    or id like 'ord_seed_%';

delete from listings
 where seller_id in (select id from users where is_seed = true)
    or id in (
      'lst_vpn', 'lst_templates', 'lst_ebook', 'lst_icons', 'lst_coldcard', 'lst_pi',
      'lst_coin', 'lst_keys', 'lst_audit', 'lst_lightning', 'lst_brand', 'lst_consult'
    );

delete from sessions where user_id in (select id from users where is_seed = true);
delete from users where is_seed = true;

update users set is_demo = false where is_demo = true;

delete from locations
 where not exists (
   select 1 from listings l
   where l.status <> 'deleted'
     and lower(l.region) = lower(locations.region)
     and lower(l.city) = lower(locations.city)
 )
 and not exists (
   select 1 from users u
   where lower(coalesce(u.default_region, '')) = lower(locations.region)
     and lower(coalesce(u.default_city, '')) = lower(locations.city)
 );

update orders set status = 'awaiting_funding' where status = 'awaiting_payment';
update orders set status = 'funded_locked' where status = 'paid_pending';
update orders set status = 'released' where status = 'completed';
