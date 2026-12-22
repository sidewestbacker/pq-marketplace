alter table mint_quotes add column if not exists purpose text;
alter table mint_quotes add column if not exists order_id text;

update mint_quotes
set purpose = case when escrow_id is not null then 'escrow_order' else 'mint' end
where purpose is null;

alter table mint_quotes alter column purpose set default 'mint';

update mint_quotes q
set order_id = e.order_id
from escrows e
where q.escrow_id = e.id
  and q.order_id is null;

create index if not exists mint_quotes_order_idx on mint_quotes (order_id, purpose, state);

create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);
