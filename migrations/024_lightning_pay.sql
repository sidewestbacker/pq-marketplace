-- Seller Lightning address, separate from the Ecash / Bey Wallet destination.
alter table users add column if not exists lightning_pay text;
alter table listings add column if not exists lightning_pay text;
