import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { secp256k1 } from "@noble/curves/secp256k1";
import { deriveMintKeys, keysetId, pointHex } from "../src/lib/mint-crypto.ts";
import { decryptSecret } from "../src/lib/wallet-crypto.ts";

const db = new PGlite(".pglite");
const buyerSession = randomBytes(32).toString("hex");
const otherSession = randomBytes(32).toString("hex");
const expires = new Date(Date.now() + 86400000).toISOString();

async function user(id, telegramId, name) {
  await db.query(
    `insert into users (id, telegram_id, username, display_name, is_demo)
     values ($1, $2, $3, $4, false)
     on conflict (id) do update set telegram_id = excluded.telegram_id`,
    [id, telegramId, name, name],
  );
}

await user("tg_escrow_buyer", "20001", "escrowbuyer");
await user("tg_escrow_seller", "20002", "escrowseller");
await user("tg_escrow_other", "20003", "escrowother");
await db.query("delete from sessions where user_id in ('tg_escrow_buyer', 'tg_escrow_other')");
await db.query("insert into sessions (id, user_id, kind, expires_at) values ($1, 'tg_escrow_buyer', 'telegram', $2)", [buyerSession, expires]);
await db.query("insert into sessions (id, user_id, kind, expires_at) values ($1, 'tg_escrow_other', 'telegram', $2)", [otherSession, expires]);

for (const id of ["ord_escrow_a", "ord_escrow_b"]) {
  await db.query("delete from escrow_events where escrow_id in (select id from escrows where order_id = $1)", [id]);
  await db.query("delete from escrows where order_id = $1", [id]);
  await db.query("delete from orders where id = $1", [id]);
}
await db.query("delete from listings where id = 'lst_escrow_mint'");
await db.query(
  `insert into listings (id, seller_id, type, category, title_pl, title_en, description_pl, description_en, price_sats, status)
   values ('lst_escrow_mint', 'tg_escrow_seller', 'digital', 'software', 'Escrow mint', 'Escrow mint', 'Escrow mint', 'Escrow mint', 8, 'active')`,
);

async function order(orderId, buyerId, escrowId, quoteId) {
  await db.query(
    `insert into orders (id, listing_id, buyer_id, seller_id, price_sats, status)
     values ($1, 'lst_escrow_mint', $2, 'tg_escrow_seller', 8, 'awaiting_funding')`,
    [orderId, buyerId],
  );
  await db.query(
    `insert into escrows (
       id, order_id, listing_id, buyer_id, seller_id, state, price_sats, seller_sats, fee_sats, fee_percent, fee_address
     ) values ($1, $2, 'lst_escrow_mint', $3, 'tg_escrow_seller', 'awaiting_funding', 8, 7, 1, 10, 'admin@bey.cash')`,
    [escrowId, orderId, buyerId],
  );
  await db.query("delete from mint_quotes where id = $1", [quoteId]);
  await db.query(
    `insert into mint_quotes (id, kind, amount, request, payment_hash, state, expiry, escrow_id, order_id, purpose)
     values ($1, 'mint', 8, 'lnbc-escrow', 'hash', 'PAID', $2, $3, $4, 'escrow_order')`,
    [quoteId, Math.floor(Date.now() / 1000) + 900, escrowId, orderId],
  );
}

await order("ord_escrow_a", "tg_escrow_buyer", "esc_escrow_a", "qt_escrow_a");
await order("ord_escrow_b", "tg_escrow_other", "esc_escrow_b", "qt_escrow_b");

await db.query("delete from mint_quotes where id in ('qt_standalone_mint', 'qt_standalone_used')");
await db.query(
  `insert into mint_quotes (id, kind, amount, request, payment_hash, state, expiry, purpose)
   values ('qt_standalone_mint', 'mint', 8, 'lnbc-mint', 'hash', 'PAID', $1, 'mint')`,
  [Math.floor(Date.now() / 1000) + 900],
);
await db.query(
  `insert into mint_quotes (id, kind, amount, request, payment_hash, state, expiry, purpose)
   values ('qt_standalone_used', 'mint', 8, 'lnbc-used', 'hash', 'ISSUED', $1, 'mint')`,
  [Math.floor(Date.now() / 1000) + 900],
);

const seedRows = await db.query("select value from mint_state where key = 'seed'");
const storedSeed = seedRows.rows[0]?.value;
if (!storedSeed) throw new Error("mint seed missing");
const seedHex = /^[0-9a-f]{64}$/i.test(storedSeed) ? storedSeed : await decryptSecret(storedSeed);
const keys = deriveMintKeys(Buffer.from(seedHex, "hex"));
await db.close();

console.log(JSON.stringify({
  buyerSession,
  otherSession,
  keysetId: keysetId(keys),
  blinded: pointHex(secp256k1.ProjectivePoint.BASE),
}));
