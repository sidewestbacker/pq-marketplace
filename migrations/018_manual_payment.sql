alter table escrows add column if not exists payment_note text;
alter table escrows add column if not exists payment_submitted_at timestamptz;
