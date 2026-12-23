-- Additive security hardening: manual proof verification audit trail & cleanup of legacy shared-token admin sessions / 6-digit OTPs
alter table escrows add column if not exists proof_status text not null default 'none';
alter table escrows add column if not exists verified_by text;
alter table escrows add column if not exists verified_at timestamptz;
alter table escrows add column if not exists verification_method text;

alter table orders add column if not exists proof_status text not null default 'none';
alter table orders add column if not exists verified_by text;
alter table orders add column if not exists verified_at timestamptz;
alter table orders add column if not exists verification_method text;

-- Backfill pending_verification for any currently submitted manual proofs
update escrows set proof_status = 'pending_verification'
where state = 'payment_submitted' and proof_status = 'none';

update orders set proof_status = 'pending_verification'
where status = 'payment_submitted' and proof_status = 'none';

-- Revoke any legacy static-token admin sessions and invalidate any old 6-digit admin OTPs
delete from admin_sessions where method = 'token';
update admin_otps set consumed_at = now() where consumed_at is null;
