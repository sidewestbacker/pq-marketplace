create unique index if not exists escrow_claims_once_uidx on escrow_claims (escrow_id, kind);
create unique index if not exists mint_proofs_secret_uidx on mint_proofs (secret_hash);

do $$
begin
  if not exists (
    select 1 from users
    where telegram_id is null and username is not null and username <> ''
    group by lower(username)
    having count(*) > 1
  ) then
    create unique index if not exists users_web_username_uidx
      on users (lower(username))
      where telegram_id is null and username is not null and username <> '';
  end if;
  if not exists (
    select 1 from users
    where lightning_address is not null and lightning_address <> ''
    group by lower(lightning_address)
    having count(*) > 1
  ) then
    create unique index if not exists users_lightning_uidx
      on users (lower(lightning_address))
      where lightning_address is not null and lightning_address <> '';
  end if;
  if not exists (
    select 1 from users
    where nostr_nip05 is not null and nostr_nip05 <> ''
    group by lower(nostr_nip05)
    having count(*) > 1
  ) then
    create unique index if not exists users_nip05_uidx
      on users (lower(nostr_nip05))
      where nostr_nip05 is not null and nostr_nip05 <> '';
  end if;
end $$;

update users
set nostr_nip05 = null
where telegram_id is null
  and username is not null
  and nostr_nip05 = lower(username) || '@bey.cash';

update users
set lightning_address = null
where lower(coalesce(lightning_address, '')) in ('admin@bey.cash', 'pay@bey.cash');

update users
set nostr_nip05 = null
where lower(coalesce(nostr_nip05, '')) in ('admin@bey.cash', 'pay@bey.cash');

update listings
set lightning_address = null
where lower(coalesce(lightning_address, '')) in ('admin@bey.cash', 'pay@bey.cash');
