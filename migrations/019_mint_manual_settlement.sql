alter table mint_quotes add column if not exists user_id text;
alter table mint_quotes add column if not exists payment_note text;
alter table mint_quotes add column if not exists payment_submitted_at timestamptz;

create index if not exists mint_quotes_user_idx on mint_quotes (user_id, created_at desc);
