alter table users alter column preferred_network set default 'solana';
update users set preferred_network = 'solana' where preferred_network is distinct from 'solana';
