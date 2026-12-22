import assert from "node:assert/strict";
import {
  chainAmountFromSats,
  solanaCreditLamports,
  solanaHasReference,
  solanaMemoTexts,
  solanaPayUri,
  splitLamports,
  verifySolanaEscrowPayment,
  verifySolanaPayment,
} from "../src/lib/payment-verify.ts";
import { isVerifiedAdminIdentity } from "../src/lib/config.ts";

assert.equal(isVerifiedAdminIdentity("1000000001"), true);
assert.equal(isVerifiedAdminIdentity("1"), false);
assert.equal(isVerifiedAdminIdentity(null), false);

const solEscrow = "Escrow111111111111111111111111111111111";
const reference = "Ref1111111111111111111111111111111111111";
const memo = "ord_bound_a";
const createdAt = 1_700_000_000_000;

assert.equal(
  solanaCreditLamports(
    {
      meta: { err: null, preBalances: [10, 5], postBalances: [10, 25] },
      transaction: { message: { accountKeys: ["payer", solEscrow] } },
    },
    solEscrow,
  ),
  20n,
);
assert.equal(
  solanaCreditLamports(
    {
      meta: { err: null, preBalances: [10, 5], postBalances: [9, 5] },
      transaction: { message: { accountKeys: [solEscrow, "other"] } },
    },
    solEscrow,
  ),
  0n,
);

const lamports = chainAmountFromSats(100_000_000, 50_000, 100, 9);
assert.equal(lamports, 500n * 10n ** 9n);

const uri = solanaPayUri(solEscrow, "0.5", "POST QUANTUM MARKETPLACE", memo, reference);
assert.match(uri, /^solana:/);
assert.match(uri, /reference=/);
assert.match(uri, new RegExp(`memo=${memo}`));

function boundTx(overrides = {}) {
  return {
    blockTime: Math.floor(createdAt / 1000) + 5,
    meta: { err: null, preBalances: [1, 0, 0], postBalances: [1, 20, 0] },
    transaction: {
      message: {
        accountKeys: ["payer", solEscrow, reference],
        instructions: [
          { program: "system", programId: "11111111111111111111111111111111", parsed: { type: "transfer" } },
          { program: "spl-memo", programId: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", parsed: memo },
        ],
      },
    },
    ...overrides,
  };
}

function solRpc(tx, status = "confirmed") {
  return async (method) => {
    if (method === "getSignatureStatuses") return { value: [{ err: null, confirmationStatus: status }] };
    return tx;
  };
}

const expected = { recipient: solEscrow, lamports: 20n, reference, memo, notBeforeMs: createdAt };

assert.equal(solanaHasReference(boundTx(), reference), true);
assert.deepEqual(solanaMemoTexts(boundTx()), [memo]);

assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx())), true);
assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx({
  meta: { err: null, preBalances: [1, 0, 0], postBalances: [1, 25, 0] },
}))), true);

assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx({
  meta: { err: null, preBalances: [1, 0, 0], postBalances: [1, 1, 0] },
}))), false);

assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx(), "processed")), false);

assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx({
  transaction: { message: { accountKeys: ["payer", solEscrow], instructions: boundTx().transaction.message.instructions } },
}))), false);

assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx({
  transaction: {
    message: {
      accountKeys: ["payer", solEscrow, reference],
      instructions: [{ program: "spl-memo", programId: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", parsed: "ord_other" }],
    },
  },
}))), false);

assert.equal(await verifySolanaPayment("sig", { ...expected, reference: "OtherRef111111111111111111111111111111" }, solRpc(boundTx())), false);
assert.equal(await verifySolanaPayment("sig", { ...expected, memo: "ord_other" }, solRpc(boundTx())), false);
assert.equal(await verifySolanaPayment("sig", expected, solRpc(boundTx({ blockTime: Math.floor(createdAt / 1000) - 1 }))), false);

assert.equal(await verifySolanaPayment("sig", expected, async () => {
  throw new Error("Invalid param: WrongSize");
}), false);

const split = splitLamports(1000n, 100, 1000, 20);
assert.equal(split.feeLamports, 100n);
assert.equal(split.devLamports, 20n);
assert.equal(split.ownerLamports, 120n);
assert.equal(split.sellerLamports, 880n);
assert.equal(split.sellerLamports + split.feeLamports + split.devLamports, 1000n);

const admin = "Admin1111111111111111111111111111111111";
function splitTx() {
  return {
    blockTime: Math.floor(createdAt / 1000) + 5,
    meta: { err: null, preBalances: [1, 0, 0, 0], postBalances: [1, 88, 12, 0] },
    transaction: {
      message: {
        accountKeys: ["payer", solEscrow, admin, reference],
        instructions: [
          { program: "system", programId: "11111111111111111111111111111111", parsed: { type: "transfer" } },
          { program: "spl-memo", programId: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", parsed: memo },
        ],
      },
    },
  };
}
const splitExpected = {
  escrowAddress: solEscrow,
  adminAddress: admin,
  sellerLamports: 88n,
  feeLamports: 10n,
  devLamports: 2n,
  totalLamports: 100n,
  reference,
  memo,
  notBeforeMs: createdAt,
};
assert.equal(await verifySolanaEscrowPayment("sig", splitExpected, solRpc(splitTx())), "split");
assert.equal(await verifySolanaEscrowPayment("sig", splitExpected, solRpc(boundTx({
  meta: { err: null, preBalances: [1, 0, 0], postBalances: [1, 100, 0] },
}))), "full");
assert.equal(await verifySolanaEscrowPayment("sig", splitExpected, solRpc(splitTx())), "split");
assert.equal(await verifySolanaEscrowPayment("sig", { ...splitExpected, feeLamports: 11n }, solRpc(splitTx())), null);

const { splitPrice } = await import("../src/lib/fees.ts");
for (const price of [1, 5, 15, 25, 99, 100, 18000, 100000]) {
  const parts = splitPrice(price);
  assert.equal(parts.sellerSats + parts.feeSats + parts.devSats, price);
  assert.equal(parts.ownerSats, parts.feeSats + parts.devSats);
}

console.log("payment guards ok");
