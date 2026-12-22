create table if not exists users (
  id text primary key,
  telegram_id text unique,
  username text,
  display_name text not null,
  photo_url text,
  lightning_address text,
  cashu_mint text,
  cashu_request text,
  nostr_nip05 text,
  is_demo boolean not null default false,
  is_seed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id),
  kind text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists listings (
  id text primary key,
  seller_id text not null references users(id),
  type text not null,
  category text not null,
  title_pl text not null,
  title_en text not null,
  description_pl text not null,
  description_en text not null,
  price_sats integer not null,
  photo_url text,
  status text not null default 'active',
  delivery_note text,
  item_condition text,
  location text,
  shipping text,
  turnaround text,
  scope text,
  lightning_address text,
  cashu_mint text,
  cashu_request text,
  payment_uri text,
  auto_post boolean not null default true,
  telegram_message_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists orders (
  id text primary key,
  listing_id text not null references listings(id),
  buyer_id text not null references users(id),
  seller_id text not null references users(id),
  price_sats integer not null,
  status text not null,
  payment_method text,
  payment_proof text,
  bolt11 text,
  payment_payload text,
  payment_confirmed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists reviews (
  id text primary key,
  order_id text not null unique references orders(id),
  listing_id text not null references listings(id),
  seller_id text not null references users(id),
  buyer_id text not null references users(id),
  rating integer not null,
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists bot_state (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create index if not exists listings_status_idx on listings (status, created_at desc);
create index if not exists orders_buyer_idx on orders (buyer_id, created_at desc);
create index if not exists orders_seller_idx on orders (seller_id, created_at desc);
create index if not exists sessions_user_idx on sessions (user_id);

insert into users (id, telegram_id, username, display_name, lightning_address, cashu_mint, nostr_nip05, is_seed)
values
  ('seller_lena', null, 'lena_pq', 'Lena Nowak', 'lena@bey.cash', 'https://mint.minibits.cash/Bitcoin', 'lena@bey.cash', true),
  ('seller_marek', null, 'marek_hardware', 'Marek Zieliński', 'marek@bey.cash', 'https://mint.minibits.cash/Bitcoin', 'marek@bey.cash', true),
  ('seller_orbit', null, 'orbit_studio', 'Studio Orbit', 'orbit@bey.cash', 'https://mint.minibits.cash/Bitcoin', 'orbit@bey.cash', true),
  ('seller_kasia', null, 'kasia_sec', 'Kasia Wójcik', 'kasia@bey.cash', 'https://mint.minibits.cash/Bitcoin', 'kasia@bey.cash', true),
  ('buyer_ola', null, 'ola_buyer', 'Ola Kamińska', null, null, null, true),
  ('buyer_piotr', null, 'piotr_btc', 'Piotr Lewandowski', null, null, null, true)
on conflict (id) do nothing;

insert into listings (
  id, seller_id, type, category, title_pl, title_en, description_pl, description_en, price_sats, photo_url, status,
  delivery_note, item_condition, location, shipping, turnaround, scope, lightning_address, cashu_mint, auto_post
) values
  ('lst_vpn', 'seller_lena', 'digital', 'licenses',
   'Licencja Post-Quantum VPN — 12 miesięcy', 'Post-Quantum VPN license — 12 months',
   'Roczna licencja na klienta VPN z hybrydowym uzgadnianiem kluczy. Dostawa: kod aktywacyjny i link do pobrania zaraz po potwierdzeniu płatności.',
   'One-year VPN client license with hybrid key exchange. Delivery: activation code and download link right after payment confirmation.',
   45000, '/listings/vpn.svg', 'active',
   'Kod i link wysyłane w czacie Telegram po potwierdzeniu płatności.', null, null, null, null, null,
   'lena@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_templates', 'seller_orbit', 'digital', 'templates',
   'Pakiet szablonów landing page Web3', 'Web3 landing page template pack',
   'Dwanaście responsywnych szablonów HTML/CSS z sekcją płatności Lightning. Pliki źródłowe i licencja komercyjna.',
   'Twelve responsive HTML/CSS templates with a Lightning payment section. Source files and a commercial license.',
   18000, '/listings/templates.svg', 'active',
   'Archiwum ZIP i klucz licencji w wiadomości po zakupie.', null, null, null, null, null,
   'orbit@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_ebook', 'seller_lena', 'digital', 'ebooks',
   'E-book: Bitcoin dla zespołów produktowych', 'E-book: Bitcoin for product teams',
   'Praktyczny przewodnik po Lightning, Cashu i rozliczeniach w sats dla zespołów, które wdrażają płatności bez kont bankowych.',
   'A practical guide to Lightning, Cashu, and sats settlement for teams adding payments without bank rails.',
   8000, '/listings/ebook.svg', 'active',
   'PDF i EPUB na prywatnym linku ważnym 30 dni.', null, null, null, null, null,
   'lena@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_icons', 'seller_orbit', 'digital', 'files',
   'Zestaw ikon kwantowych SVG', 'Quantum icon set, SVG',
   '240 ikon w siatce 24 px: portfele, węzły, klucze i statusy płatności. Pliki SVG i Figma.',
   '240 icons on a 24 px grid: wallets, nodes, keys, and payment states. SVG and Figma files.',
   12000, '/listings/icons.svg', 'active',
   'Link do paczki plików po potwierdzeniu zamówienia.', null, null, null, null, null,
   'orbit@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_coldcard', 'seller_marek', 'physical', 'hardware',
   'Coldcard Mk4 — stan bardzo dobry', 'Coldcard Mk4 — very good condition',
   'Portfel sprzętowy po jednym właścicielu, z oryginalnym pudełkiem i kartami zapasowymi. Bez seeda, urządzenie zresetowane.',
   'Hardware wallet from one owner, with the original box and backup cards. No seed included; the device is wiped.',
   220000, '/listings/coldcard.svg', 'active',
   null, 'very_good', 'Kraków', 'InPost Paczkomat lub odbiór osobisty', null, null,
   'marek@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_pi', 'seller_marek', 'physical', 'electronics',
   'Raspberry Pi 5 8 GB — zestaw węzła', 'Raspberry Pi 5 8 GB node kit',
   'Płytka, oficjalny zasilacz, obudowa z wentylatorem i karta 128 GB. Gotowe pod lekki węzeł lub podpis offline.',
   'Board, official power supply, fan case, and a 128 GB card. Ready for a light node or offline signing.',
   95000, '/listings/pi.svg', 'active',
   null, 'new', 'Gdańsk', 'Wysyłka kurierem w PL, 1–2 dni', null, null,
   'marek@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_coin', 'seller_marek', 'physical', 'collectibles',
   'Moneta kolekcjonerska Genesis 2024', 'Genesis 2024 collector coin',
   'Limitowana moneta mosiężna, numer 118/500, w kapslu. Stan menniczy, bez obiegu.',
   'Limited brass coin, number 118/500, in a capsule. Mint state, never circulated.',
   35000, '/listings/coin.svg', 'active',
   null, 'mint', 'Wrocław', 'List polecony z numerem nadania', null, null,
   'marek@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_keys', 'seller_marek', 'physical', 'electronics',
   'Klawiatura mechaniczna 65% — cicha', 'Quiet 65% mechanical keyboard',
   'Hot-swap, przełączniki silent, układ ISO-PL. Używana kilka miesięcy, bez śladów zużycia keycapów.',
   'Hot-swap, silent switches, ISO-PL layout. Used for a few months, keycaps show no wear.',
   48000, '/listings/keys.svg', 'active',
   null, 'good', 'Poznań', 'Paczkomat InPost, ubezpieczona', null, null,
   'marek@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_audit', 'seller_kasia', 'service', 'security',
   'Audyt bezpieczeństwa smart kontraktów', 'Smart contract security audit',
   'Przegląd kodu, testy właściwości i raport z priorytetami. Zakres do 800 linii Solidity lub jednego programu Solana.',
   'Code review, property tests, and a prioritized report. Scope up to 800 lines of Solidity or one Solana program.',
   350000, '/listings/audit.svg', 'active',
   null, null, null, null, '7 dni roboczych', 'Raport PDF, call omawiający i jedna runda poprawek.',
   'kasia@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_lightning', 'seller_kasia', 'service', 'development',
   'Wdrożenie płatności Lightning w sklepie', 'Lightning checkout integration',
   'Podłączenie LNURL-pay i adresu Lightning do istniejącego sklepu, webhook statusu i krótka dokumentacja dla zespołu.',
   'Connect LNURL-pay and a Lightning Address to an existing shop, with a status webhook and short team docs.',
   180000, '/listings/lightning.svg', 'active',
   null, null, null, null, '10 dni roboczych', 'Integracja, test płatności i przekazanie repozytorium.',
   'kasia@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_brand', 'seller_orbit', 'service', 'design',
   'Identyfikacja wizualna marki', 'Brand identity design',
   'Znak, paleta, typografia i zestaw grafik do Mini App oraz kanału Telegram. Dwie rundy poprawek.',
   'Mark, palette, type, and a graphic set for a Mini App and Telegram channel. Two revision rounds.',
   90000, '/listings/brand.svg', 'active',
   null, null, null, null, '5 dni roboczych', 'Pliki SVG/PNG, mini przewodnik i makieta ekranu głównego.',
   'orbit@bey.cash', 'https://mint.minibits.cash/Bitcoin', false),
  ('lst_consult', 'seller_lena', 'service', 'consulting',
   'Konsultacja architektury post-quantum', 'Post-quantum architecture consult',
   'Godzinna sesja o migracji podpisów, hybrydowym TLS i przechowywaniu kluczy. Notatka z rekomendacjami po spotkaniu.',
   'A one-hour session on signature migration, hybrid TLS, and key storage. Written recommendations after the call.',
   60000, '/listings/consult.svg', 'active',
   null, null, null, null, 'termin w ciągu 3 dni', '60 minut rozmowy i notatka z rekomendacjami.',
   'lena@bey.cash', 'https://mint.minibits.cash/Bitcoin', false)
on conflict (id) do nothing;

insert into orders (id, listing_id, buyer_id, seller_id, price_sats, status, payment_method, payment_confirmed_at)
values
  ('ord_seed_1', 'lst_ebook', 'buyer_ola', 'seller_lena', 8000, 'completed', 'lightning', now()),
  ('ord_seed_2', 'lst_coin', 'buyer_piotr', 'seller_marek', 35000, 'completed', 'cashu', now()),
  ('ord_seed_3', 'lst_brand', 'buyer_ola', 'seller_orbit', 90000, 'completed', 'lightning', now())
on conflict (id) do nothing;

insert into reviews (id, order_id, listing_id, seller_id, buyer_id, rating, comment)
values
  ('rev_1', 'ord_seed_1', 'lst_ebook', 'seller_lena', 'buyer_ola', 5, 'Szybka dostawa PDF i jasne przykłady rozliczeń w sats.'),
  ('rev_2', 'ord_seed_2', 'lst_coin', 'seller_marek', 'buyer_piotr', 5, 'Moneta zgodna z opisem, kapsel bez rys.'),
  ('rev_3', 'ord_seed_3', 'lst_brand', 'seller_orbit', 'buyer_ola', 4, 'Czysty znak i dobre pliki do kanału.')
on conflict (id) do nothing;
