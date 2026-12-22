import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { detectLang } from "../src/lib/i18n.ts";
import { splitPrice } from "../src/lib/fees.ts";
import { splitLamports } from "../src/lib/payment-verify.ts";
import { keypairFromSecret, parseEscrowSecret } from "../src/lib/solana-escrow.ts";

const seed = Keypair.generate();
const generated = await seed;
const secret = generated.secretKey;
const publicKey = generated.publicKey.toBase58();

const base58 = bs58.encode(secret);
const json = JSON.stringify(Array.from(secret));
const hex = Buffer.from(secret).toString("hex");

for (const raw of [base58, json, hex]) {
  const parsed = parseEscrowSecret(raw);
  const restored = await keypairFromSecret(parsed);
  assert.equal(restored.publicKey.toBase58(), publicKey);
}

assert.throws(() => parseEscrowSecret("not-a-key"), /invalid_escrow_key/);
try {
  parseEscrowSecret(base58.slice(0, 12));
  assert.fail("short key accepted");
} catch (error) {
  assert.equal(error instanceof Error ? error.message : "", "invalid_escrow_key");
  assert.equal(String(error).includes(base58.slice(0, 12)), false);
}

assert.equal(detectLang(""), "de");
assert.equal(detectLang(null), "de");
assert.equal(detectLang("pl"), "pl");

const split = splitPrice(10_000);
assert.equal(split.sellerSats, 8800);
assert.equal(split.feeSats, 1000);
assert.equal(split.devSats, 200);
assert.equal(split.sellerSats + split.feeSats + split.devSats, split.priceSats);

for (let price = 1; price <= 2500; price += 1) {
  const item = splitPrice(price);
  assert.equal(item.sellerSats + item.feeSats + item.devSats, item.priceSats);
}

const lamports = splitLamports(1_000_000_000n, 1000, 10_000, 200);
assert.equal(lamports.sellerLamports + lamports.feeLamports + lamports.devLamports, 1_000_000_000n);
assert.equal(lamports.ownerLamports, lamports.feeLamports + lamports.devLamports);

const flags = readFileSync(new URL("../src/components/LangFlag.tsx", import.meta.url), "utf8");
assert.match(flags, /<svg/);
assert.match(flags, /lang-flag/);
for (const lang of ["de", "pl", "en", "ru", "uk"]) assert.match(flags, new RegExp(`${lang}:`));
assert.equal(flags.includes("🇩🇪") || flags.includes("🇵🇱"), false);

const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
assert.match(layout, /lang="de"/);

const market = readFileSync(new URL("../src/components/MarketApp.tsx", import.meta.url), "utf8");
assert.match(market, /useState<Lang>\("de"\)/);
assert.match(market, /\["de", "pl", "en", "ru", "uk"\]/);

const escrowSource = readFileSync(new URL("../src/lib/solana-escrow.ts", import.meta.url), "utf8");
assert.equal(escrowSource.includes("console.log"), false);
assert.match(escrowSource, /SOLANA_ESCROW_PRIVATE_KEY/);

console.log("solana escrow checks ok");
