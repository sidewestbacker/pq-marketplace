import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const base = process.env.PQ_BASE_URL ?? "http://127.0.0.1:3000";
const fixture = JSON.parse(await readFile("/tmp/pq-escrow-mint.json", "utf8"));
const output = { amount: 8, id: fixture.keysetId, B_: fixture.blinded };

async function mint(path, quote) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quote, outputs: [output] }),
  });
  return { status: response.status, body: await response.json() };
}

const escrowMint = await mint("/v1/mint/bolt11", "qt_escrow_a");
assert.equal(escrowMint.status, 403, JSON.stringify(escrowMint));
const escrowMintAlias = await mint("/mint/v1/mint/bolt11", "qt_escrow_a");
assert.equal(escrowMintAlias.status, 403, JSON.stringify(escrowMintAlias));

const escrowQuote = await fetch(`${base}/v1/mint/quote/bolt11/qt_escrow_a`);
assert.equal(escrowQuote.status, 403);
const escrowQuoteAlias = await fetch(`${base}/mint/v1/mint/quote/bolt11/qt_escrow_a`);
assert.equal(escrowQuoteAlias.status, 403);

async function fund(orderId, quote, cookie) {
  const response = await fetch(`${base}/api/orders/${orderId}/proof`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `pq_session=${cookie}` },
    body: JSON.stringify({ method: "lightning", proof: quote }),
  });
  return { status: response.status, body: await response.json() };
}

const wrongOrder = await fund("ord_escrow_b", "qt_escrow_a", fixture.otherSession);
assert.equal(wrongOrder.status, 400, JSON.stringify(wrongOrder));
assert.equal(wrongOrder.body.error, "quote_mismatch");

const standaloneFund = await fund("ord_escrow_a", "qt_standalone_used", fixture.buyerSession);
assert.equal(standaloneFund.status, 400, JSON.stringify(standaloneFund));
assert.equal(standaloneFund.body.error, "quote_mismatch");

const paidStandaloneFund = await fund("ord_escrow_b", "qt_standalone_mint", fixture.otherSession);
assert.equal(paidStandaloneFund.status, 400, JSON.stringify(paidStandaloneFund));
assert.equal(paidStandaloneFund.body.error, "quote_mismatch");

const funded = await Promise.all([
  fund("ord_escrow_a", "qt_escrow_a", fixture.buyerSession),
  fund("ord_escrow_a", "qt_escrow_a", fixture.buyerSession),
]);
assert.equal(funded.filter((item) => item.status === 200).length, 1, JSON.stringify(funded));
assert.equal(funded.filter((item) => item.status !== 200).length, 1, JSON.stringify(funded));

const reuse = await fund("ord_escrow_a", "qt_escrow_a", fixture.buyerSession);
assert.notEqual(reuse.status, 200, JSON.stringify(reuse));

const standalone = await Promise.all([
  mint("/v1/mint/bolt11", "qt_standalone_mint"),
  mint("/v1/mint/bolt11", "qt_standalone_mint"),
]);
assert.equal(standalone.filter((item) => item.status === 200).length, 1, JSON.stringify(standalone));
assert.equal(standalone.filter((item) => item.status === 409).length, 1, JSON.stringify(standalone));

const callbackGet = await fetch(`${base}/api/auth/telegram/callback?code=${"ab".repeat(24)}`);
assert.equal(callbackGet.status, 405);

const adminDenied = await fetch(`${base}/api/admin/overview`);
assert.equal(adminDenied.status, 403);
const walletDenied = await fetch(`${base}/api/wallet`);
assert.equal(walletDenied.status, 401);
const proofDenied = await fetch(`${base}/api/orders/ord_escrow_a/proof`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ method: "lightning", proof: "qt_escrow_a" }),
});
assert.equal(proofDenied.status, 401);

console.log("escrow mint binding checks ok");
