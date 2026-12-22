import { createHash, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { secp256k1 } from "@noble/curves/secp256k1";
import { deriveMintKeys, hashToCurve, keysetId, pointHex } from "../src/lib/mint-crypto.ts";
import { decryptSecret } from "../src/lib/wallet-crypto.ts";

const db = new PGlite(".pglite");
const buyerSession = randomBytes(32).toString("hex");
const sellerSession = randomBytes(32).toString("hex");
const expires = new Date(Date.now() + 86400000).toISOString();

async function upsertUser(id, telegramId, name) {
  await db.query(
    `insert into users (id, telegram_id, username, display_name, is_demo)
     values ($1, $2, $3, $4, false)
     on conflict (id) do update set telegram_id = excluded.telegram_id, display_name = excluded.display_name`,
    [id, telegramId, name, name],
  );
}

await upsertUser("tg_race_buyer", "10001", "racebuyer");
await upsertUser("tg_race_seller", "10002", "raceseller");
await db.query("delete from sessions where user_id in ('tg_race_buyer', 'tg_race_seller')");
await db.query("insert into sessions (id, user_id, kind, expires_at) values ($1, 'tg_race_buyer', 'telegram', $2)", [buyerSession, expires]);
await db.query("insert into sessions (id, user_id, kind, expires_at) values ($1, 'tg_race_seller', 'telegram', $2)", [sellerSession, expires]);

await db.query("delete from escrow_claims where escrow_id = 'esc_race_claim'");
await db.query("delete from escrows where id = 'esc_race_claim'");
await db.query("delete from orders where id = 'ord_race_claim'");
await db.query("delete from listings where id = 'lst_race_claim'");
await db.query(
  `insert into listings (id, seller_id, type, category, title_pl, title_en, description_pl, description_en, price_sats, status)
   values ('lst_race_claim', 'tg_race_seller', 'digital', 'software', 'Race', 'Race', 'Race listing', 'Race listing', 8, 'active')`,
);
await db.query(
  `insert into orders (id, listing_id, buyer_id, seller_id, price_sats, status)
   values ('ord_race_claim', 'lst_race_claim', 'tg_race_buyer', 'tg_race_seller', 8, 'refunded')`,
);
await db.query(
  `insert into escrows (
     id, order_id, listing_id, buyer_id, seller_id, state, price_sats, seller_sats, fee_sats, fee_percent, fee_address, funding_method, payout_status
   ) values (
     'esc_race_claim', 'ord_race_claim', 'lst_race_claim', 'tg_race_buyer', 'tg_race_seller', 'refunded', 8, 7, 1, 10, 'admin@bey.cash', 'cashu', 'claimable'
   )`,
);

await db.query("delete from mint_quotes where id in ('qt_race_mint', 'mlt_race_melt')");
await db.query(
  `insert into mint_quotes (id, kind, amount, request, payment_hash, state, expiry)
   values ('qt_race_mint', 'mint', 8, 'lnbc-test', 'hash', 'PAID', $1)`,
  [Math.floor(Date.now() / 1000) + 900],
);

const seedRows = await db.query("select value from mint_state where key = 'seed'");
const storedSeed = seedRows.rows[0]?.value;
if (!storedSeed) throw new Error("mint seed missing");
const seedHex = /^[0-9a-f]{64}$/i.test(storedSeed) ? storedSeed : await decryptSecret(storedSeed);
const keys = deriveMintKeys(Buffer.from(seedHex, "hex"));
const key = keys.find((item) => item.amount === 8);
if (!key) throw new Error("missing key");
const secret = randomBytes(16).toString("hex");
const proof = {
  amount: 8,
  id: keysetId(keys),
  secret,
  C: pointHex(hashToCurve(secret).multiply(key.privateKey)),
};
const y = pointHex(hashToCurve(secret));
await db.query("delete from mint_proofs where y = $1", [y]);

const blinded = pointHex(secp256k1.ProjectivePoint.BASE);
await db.close();

console.log(JSON.stringify({
  buyerSession,
  sellerSession,
  keysetId: keysetId(keys),
  blinded,
  proof,
}));
