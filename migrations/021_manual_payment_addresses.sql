-- Each user enters their own Bey Wallet, Cashu mint, and Cashu address.
alter table users add column if not exists lightning_address text;
alter table users add column if not exists cashu_mint text;
alter table users add column if not exists cashu_request text;
alter table listings add column if not exists lightning_address text;
alter table listings add column if not exists cashu_mint text;
alter table listings add column if not exists cashu_request text;
