import { platformFeeAddress } from "./fees";
import { BOT_USERNAME } from "./config";
import { createHash, randomBytes } from "node:crypto";
import { sql, withTransaction } from "./db";
import { newId } from "./ids";
import {
  deriveMintKeys,
  keysetId,
  proofY,
  signBlinded,
  verifyProof,
  type MintKey,
} from "./mint-crypto";
import { bolt11AmountSats, lightningBackendReady, payBackendInvoice } from "./lightning-backend";
import { decodeCashuToken, encodeCashuToken, type CashuProof } from "./cashu-token";
import { decryptSecret, encryptSecret } from "./wallet-crypto";

type BlindOutput = { amount: number; id: string; B_: string };
type Signature = { id: string; amount: number; C_: string };

const cache = globalThis as unknown as { pqMint?: Promise<{ seed: Uint8Array; keys: MintKey[]; id: string }> };

function seedFromSecret(secret: string): Uint8Array {
  return createHash("sha256").update(secret).digest();
}

function isPlainSeed(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value);
}

export async function decodeStoredMintSeed(stored: string): Promise<string> {
  if (isPlainSeed(stored)) return stored.toLowerCase();
  const seedHex = (await decryptSecret(stored)).trim().toLowerCase();
  if (!isPlainSeed(seedHex)) throw new Error("invalid_mint_seed");
  return seedHex;
}

async function sealMintSeed(seedHex: string): Promise<string> {
  return encryptSecret(seedHex);
}

async function loadMint() {
  cache.pqMint ??= (async () => {
    const rows = await sql<{ value: string }>("select value from mint_state where key = 'seed'");
    let stored = rows[0]?.value ?? "";
    if (!stored) {
      const env = process.env.MINT_PRIVATE_KEY?.trim() ?? "";
      const seedHex = env ? Buffer.from(seedFromSecret(env)).toString("hex") : randomBytes(32).toString("hex");
      await sql(
        `insert into mint_state (key, value, updated_at) values ('seed', $1, now())
         on conflict (key) do nothing`,
        [await sealMintSeed(seedHex)],
      );
      const again = await sql<{ value: string }>("select value from mint_state where key = 'seed'");
      stored = again[0]?.value ?? "";
    }
    const seedHex = await decodeStoredMintSeed(stored);
    if (isPlainSeed(stored)) {
      await sql(
        "update mint_state set value = $1, updated_at = now() where key = 'seed' and value = $2",
        [await sealMintSeed(seedHex), stored],
      );
    }
    const seed = Buffer.from(seedHex, "hex");
    const keys = deriveMintKeys(seed);
    return { seed, keys, id: keysetId(keys) };
  })().catch((error) => {
    cache.pqMint = undefined;
    throw error;
  });
  return cache.pqMint;
}

function keyFor(keys: MintKey[], amount: number): MintKey {
  const key = keys.find((item) => item.amount === amount);
  if (!key) throw new Error("unsupported_amount");
  return key;
}

export async function mintInfo(mintUrl: string) {
  const mint = await loadMint();
  return {
    name: "POST QUANTUM MINT",
    pubkey: mint.keys[0]?.publicKey,
    version: "PostQuantumMint/1.0.0",
    description: "Cashu mint for POST QUANTUM MARKETPLACE and Bey Wallet.",
    description_long: "Cashu swap, check, and restore are available. Lightning mint and melt settle manually through Bey Wallet.",
    contact: [{ method: "telegram", info: `@${BOT_USERNAME}` }],
    motd: "POST QUANTUM MINT is ready. Marketplace payments are sent manually.",
    icon_url: `${mintUrl.replace(/\/$/, "")}/og.jpg`,
    urls: [mintUrl.replace(/\/$/, "")],
    time: Math.floor(Date.now() / 1000),
    nuts: {
      "4": { methods: [{ method: "bolt11", unit: "sat", min_amount: 1, max_amount: 1_000_000 }], disabled: true },
      "5": { methods: [{ method: "bolt11", unit: "sat", min_amount: 1, max_amount: 1_000_000 }], disabled: true },
      "7": { supported: true },
      "8": { supported: false },
      "9": { supported: true },
      "10": { supported: false },
      "11": { supported: false },
      "12": { supported: false },
    },
    backend: "manual",
    keysetId: mint.id,
  };
}

export async function mintKeys(id?: string) {
  const mint = await loadMint();
  if (id && id !== mint.id) return { keysets: [] };
  const keys: Record<string, string> = {};
  for (const key of mint.keys) keys[String(key.amount)] = key.publicKey;
  return { keysets: [{ id: mint.id, unit: "sat", keys }] };
}

export async function mintKeysets() {
  const mint = await loadMint();
  return { keysets: [{ id: mint.id, unit: "sat", active: true, input_fee_ppk: 0 }] };
}

async function refreshQuote(id: string) {
  const rows = await sql<{
    id: string;
    kind: string;
    amount: number;
    fee_reserve: number;
    request: string | null;
    payment_hash: string | null;
    state: string;
    expiry: string | number;
    escrow_id: string | null;
    order_id: string | null;
    purpose: string | null;
  }>("select * from mint_quotes where id = $1", [id]);
  const quote = rows[0];
  if (!quote) return null;
  return quote;
}

export function quoteBoundToEscrow(quote: { purpose?: string | null; escrow_id?: string | null; order_id?: string | null }): boolean {
  return quote.purpose === "escrow_order" || Boolean(quote.escrow_id) || Boolean(quote.order_id);
}

export async function createMintQuote(amount: number, binding?: { escrowId: string; orderId: string }, userId?: string) {
  if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) throw new Error("invalid_amount");
  const id = newId("qt");
  const expiry = Math.floor(Date.now() / 1000) + (binding ? 900 : 86_400);
  const purpose = binding ? "escrow_order" : "mint";
  const request = `manual-mint:${amount}:${id}`;
  await sql(
    `insert into mint_quotes (id, kind, amount, request, payment_hash, state, expiry, escrow_id, order_id, purpose, user_id)
     values ($1, 'mint', $2, $3, null, 'UNPAID', $4, $5, $6, $7, $8)`,
    [id, amount, request, expiry, binding?.escrowId ?? null, binding?.orderId ?? null, purpose, userId ?? null],
  );
  return { quote: id, request, state: "UNPAID", paid: false, expiry, amount, unit: "sat", settlement: "manual" };
}

export async function submitMintPayment(quoteId: string, userId: string, reference: string) {
  const note = reference.trim().slice(0, 180);
  if (note.length < 4 || /^qt_/i.test(note)) throw new Error("invalid_proof");
  const updated = await sql<{ id: string }>(
    `update mint_quotes
     set payment_note = $3, payment_submitted_at = now()
     where id = $1 and user_id = $2 and kind = 'mint' and state = 'UNPAID'
       and coalesce(purpose, 'mint') = 'mint' and escrow_id is null and order_id is null
     returning id`,
    [quoteId, userId, note],
  );
  if (!updated[0]) throw new Error("quote_missing");
}

export async function confirmMintPayment(quoteId: string) {
  const updated = await sql<{ id: string }>(
    `update mint_quotes set state = 'PAID'
     where id = $1 and kind = 'mint' and state = 'UNPAID'
       and payment_note is not null
       and coalesce(purpose, 'mint') = 'mint' and escrow_id is null and order_id is null
     returning id`,
    [quoteId],
  );
  if (!updated[0]) throw new Error("quote_unpaid");
}

export async function mintQuoteState(id: string) {
  const quote = await refreshQuote(id);
  if (!quote || quote.kind !== "mint") return null;
  return {
    quote: quote.id,
    request: quote.request,
    state: quote.state,
    paid: quote.state === "PAID" || quote.state === "ISSUED",
    expiry: Number(quote.expiry),
    amount: Number(quote.amount),
    unit: "sat",
    purpose: quote.purpose ?? (quote.escrow_id || quote.order_id ? "escrow_order" : "mint"),
    escrowId: quote.escrow_id,
    orderId: quote.order_id,
  };
}

export async function publicMintQuoteState(id: string) {
  const quote = await mintQuoteState(id);
  if (!quote) return null;
  if (quoteBoundToEscrow({ purpose: quote.purpose, escrow_id: quote.escrowId, order_id: quote.orderId })) {
    throw new Error("quote_escrow_bound");
  }
  return {
    quote: quote.quote,
    request: quote.request,
    state: quote.state,
    paid: quote.paid,
    expiry: quote.expiry,
    amount: quote.amount,
    unit: quote.unit,
  };
}

async function signOutputs(outputs: BlindOutput[]): Promise<Signature[]> {
  const mint = await loadMint();
  const signatures: Signature[] = [];
  for (const output of outputs) {
    if (output.id !== mint.id) throw new Error("unknown_keyset");
    const key = keyFor(mint.keys, Number(output.amount));
    const signature = signBlinded(key.privateKey, output.B_);
    await sql(
      `insert into mint_promises (blinded, amount, keyset_id, signature)
       values ($1, $2, $3, $4)
       on conflict (blinded) do nothing`,
      [output.B_, output.amount, mint.id, signature],
    );
    signatures.push({ id: mint.id, amount: output.amount, C_: signature });
  }
  return signatures;
}

export async function mintFromQuote(quoteId: string, outputs: BlindOutput[]) {
  const quote = await refreshQuote(quoteId);
  if (!quote || quote.kind !== "mint") throw new Error("quote_missing");
  if (quoteBoundToEscrow(quote) || (quote.purpose ?? "mint") !== "mint") throw new Error("quote_escrow_bound");
  if (quote.state === "ISSUED" || quote.state === "ISSUING") throw new Error("quote_issued");
  if (quote.state !== "PAID") throw new Error("quote_unpaid");
  const total = outputs.reduce((sum, output) => sum + Number(output.amount), 0);
  if (total !== Number(quote.amount)) throw new Error("amount_mismatch");
  return withTransaction(async () => {
    const claimed = await sql<{ id: string; amount: number }>(
      `update mint_quotes set state = 'ISSUING'
       where id = $1 and kind = 'mint' and state = 'PAID'
         and coalesce(purpose, 'mint') = 'mint' and escrow_id is null and order_id is null
       returning id, amount`,
      [quoteId],
    );
    if (!claimed[0]) throw new Error("quote_issued");
    if (total !== Number(claimed[0].amount)) throw new Error("amount_mismatch");
    const signatures = await signOutputs(outputs);
    const issued = await sql<{ id: string }>(
      "update mint_quotes set state = 'ISSUED' where id = $1 and state = 'ISSUING' returning id",
      [quoteId],
    );
    if (!issued[0]) throw new Error("quote_issued");
    return { signatures };
  });
}

async function spendProofs(proofs: CashuProof[], nextState: "spent" | "locked" | "pending", escrowId?: string) {
  const mint = await loadMint();
  let total = 0;
  const ys: string[] = [];
  for (const proof of proofs) {
    if (proof.id && proof.id !== mint.id) throw new Error("unknown_keyset");
    const key = keyFor(mint.keys, proof.amount);
    if (!verifyProof(key.privateKey, proof.secret, proof.C)) throw new Error("invalid_proof");
    const y = proofY(proof.secret);
    const secretHash = createHash("sha256").update(proof.secret).digest("hex");
    const spent = await sql<{ y: string }>(
      `insert into mint_proofs (y, amount, keyset_id, secret_hash, state, escrow_id)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (y) do update
         set state = excluded.state, escrow_id = excluded.escrow_id
         where mint_proofs.state = 'unspent'
       returning y`,
      [y, proof.amount, mint.id, secretHash, nextState, escrowId ?? null],
    );
    if (!spent[0]) throw new Error("proof_spent");
    ys.push(y);
    total += proof.amount;
  }
  return { total, ys };
}

export async function swapProofs(inputs: CashuProof[], outputs: BlindOutput[]) {
  const total = outputs.reduce((sum, output) => sum + Number(output.amount), 0);
  const inputTotal = inputs.reduce((sum, proof) => sum + Number(proof.amount), 0);
  if (total !== inputTotal) throw new Error("amount_mismatch");
  return withTransaction(async () => {
    const spent = await spendProofs(inputs, "spent");
    if (total !== spent.total) throw new Error("amount_mismatch");
    return { signatures: await signOutputs(outputs) };
  });
}

export async function checkProofState(ys: string[]) {
  const states = [];
  for (const y of ys) {
    const rows = await sql<{ state: string }>("select state from mint_proofs where y = $1", [y]);
    const state = rows[0]?.state;
    states.push({
      Y: y,
      state: state === "spent" || state === "locked" ? "SPENT" : state === "pending" ? "PENDING" : "UNSPENT",
      witness: null,
    });
  }
  return { states };
}

export async function restorePromises(outputs: BlindOutput[]) {
  const foundOutputs: BlindOutput[] = [];
  const signatures: Signature[] = [];
  for (const output of outputs) {
    const rows = await sql<{ signature: string; amount: number; keyset_id: string }>(
      "select signature, amount, keyset_id from mint_promises where blinded = $1",
      [output.B_],
    );
    if (!rows[0]) continue;
    foundOutputs.push(output);
    signatures.push({ id: rows[0].keyset_id, amount: Number(rows[0].amount), C_: rows[0].signature });
  }
  return { outputs: foundOutputs, signatures };
}

export async function createMeltQuote(request: string) {
  const amount = bolt11AmountSats(request);
  if (!amount) throw new Error("invalid_invoice");
  const feeReserve = Math.max(1, Math.ceil(amount * 0.01));
  const id = newId("mlt");
  const expiry = Math.floor(Date.now() / 1000) + 900;
  await sql(
    `insert into mint_quotes (id, kind, amount, fee_reserve, request, state, expiry)
     values ($1, 'melt', $2, $3, $4, 'UNPAID', $5)`,
    [id, amount, feeReserve, request, expiry],
  );
  return { quote: id, amount, fee_reserve: feeReserve, state: "UNPAID", paid: false, expiry, unit: "sat" };
}

export async function meltQuoteState(id: string) {
  const rows = await sql<{ id: string; amount: number; fee_reserve: number; state: string; expiry: string | number }>(
    "select id, amount, fee_reserve, state, expiry from mint_quotes where id = $1 and kind = 'melt'",
    [id],
  );
  const quote = rows[0];
  if (!quote) return null;
  return {
    quote: quote.id,
    amount: Number(quote.amount),
    fee_reserve: Number(quote.fee_reserve),
    state: quote.state,
    paid: quote.state === "PAID",
    expiry: Number(quote.expiry),
    unit: "sat",
  };
}

export async function meltFromQuote(quoteId: string, inputs: CashuProof[], outputs: BlindOutput[] = []) {
  const rows = await sql<{ id: string; amount: number; fee_reserve: number; request: string | null; state: string }>(
    "select id, amount, fee_reserve, request, state from mint_quotes where id = $1 and kind = 'melt'",
    [quoteId],
  );
  const quote = rows[0];
  if (!quote || !quote.request) throw new Error("quote_missing");
  if (quote.state === "PAID" || quote.state === "MELTING") throw new Error("quote_paid");
  const locked = await sql<{ id: string }>(
    "update mint_quotes set state = 'MELTING' where id = $1 and kind = 'melt' and state = 'UNPAID' returning id",
    [quoteId],
  );
  if (!locked[0]) throw new Error("quote_paid");
  const needed = Number(quote.amount) + Number(quote.fee_reserve);
  let spent: { total: number; ys: string[] };
  try {
    spent = await withTransaction(async () => {
      const next = await spendProofs(inputs, "pending");
      if (next.total < needed) throw new Error("insufficient_proofs");
      return next;
    });
  } catch (error) {
    await sql("update mint_quotes set state = 'UNPAID' where id = $1 and state = 'MELTING'", [quoteId]);
    throw error;
  }
  if (!lightningBackendReady()) {
    await withTransaction(async () => {
      for (const y of spent.ys) await sql("update mint_proofs set state = 'unspent' where y = $1 and state = 'pending'", [y]);
      await sql("update mint_quotes set state = 'UNPAID' where id = $1 and state = 'MELTING'", [quoteId]);
    });
    throw new Error("melt_manual");
  }
  const paid = await payBackendInvoice(quote.request);
  if (!paid) {
    await withTransaction(async () => {
      for (const y of spent.ys) await sql("update mint_proofs set state = 'unspent' where y = $1 and state = 'pending'", [y]);
      await sql("update mint_quotes set state = 'UNPAID' where id = $1 and state = 'MELTING'", [quoteId]);
    });
    throw new Error("melt_failed");
  }
  for (const y of spent.ys) await sql("update mint_proofs set state = 'spent' where y = $1 and state = 'pending'", [y]);
  const changeAmount = spent.total - Number(quote.amount);
  const changeOutputs = outputs.filter((output) => Number(output.amount) > 0);
  const changeTotal = changeOutputs.reduce((sum, output) => sum + Number(output.amount), 0);
  const signatures = changeTotal === changeAmount && changeOutputs.length > 0 ? await signOutputs(changeOutputs) : [];
  await sql("update mint_quotes set state = 'PAID' where id = $1 and state = 'MELTING'", [quoteId]);
  return { paid: true, state: "PAID", payment_preimage: null, change: signatures };
}

export async function lockCashuToken(token: string, escrowId: string, minimum: number) {
  const decoded = decodeCashuToken(token);
  if (decoded.proofs.length === 0) throw new Error("invalid_cashu_token");
  return withTransaction(async () => {
    const locked = await spendProofs(decoded.proofs, "locked", escrowId);
    if (locked.total < minimum) throw new Error("insufficient_proofs");
    return locked.total;
  });
}

export async function issueEscrowClaim(mintUrl: string, amount: number, outputs: BlindOutput[]) {
  const total = outputs.reduce((sum, output) => sum + Number(output.amount), 0);
  if (total !== amount) throw new Error("amount_mismatch");
  const signatures = await signOutputs(outputs);
  const mint = await loadMint();
  // The wallet unblinds these signatures. Returning blinded signatures only is not a spendable token.
  return { signatures, keysetId: mint.id, mintUrl };
}

export async function mintPublicStatus(mintUrl: string) {
  const mint = await loadMint();
  const fees = await sql<{ total: string; count: string }>(
    "select coalesce(sum(amount_sats), 0)::text as total, count(*)::text as count from fee_ledger",
  );
  return {
    name: "POST QUANTUM MINT",
    mintUrl,
    keysetId: mint.id,
    nuts: ["NUT-00", "NUT-01", "NUT-02", "NUT-03", "NUT-04", "NUT-05", "NUT-06", "NUT-07"],
    lightningConnected: false,
    lightningBackend: "manual",
    statusText: "POST QUANTUM MINT is ready. Marketplace payments are sent manually.",
    feeAddress: platformFeeAddress(),
    feeTotalSats: Number(fees[0]?.total ?? 0),
    feeCount: Number(fees[0]?.count ?? 0),
  };
}

export { encodeCashuToken };
