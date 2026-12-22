import { createHash } from "node:crypto";
import { isVerifiedAdminIdentity } from "./config";
import { sql } from "./db";
import { splitPrice } from "./fees";
import { newId } from "./ids";
import { quoteLightning } from "./lnurl";
import { lockCashuToken } from "./mint";
import { withTransaction } from "./db";
import { botText, langForTelegramId } from "./bot-copy";
import { notifyUser } from "./telegram";
import type { SessionUser } from "./auth";

export type EscrowState =
  | "awaiting_funding"
  | "payment_submitted"
  | "funded_locked"
  | "delivered"
  | "released"
  | "disputed"
  | "refunded"
  | "cancelled";

export type EscrowRow = {
  id: string;
  order_id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  state: EscrowState;
  price_sats: number;
  seller_sats: number;
  fee_sats: number;
  fee_percent: number;
  fee_address: string;
  funding_method: string | null;
  funding_ref: string | null;
  delivery_note: string | null;
  dispute_reason: string | null;
  disputed_by: string | null;
  delivered_at: string | null;
  auto_release_at: string | null;
  released_at: string | null;
  refunded_at: string | null;
  payout_status: string | null;
  fee_status: string;
  fee_bolt11: string | null;
  payment_note: string | null;
  payment_submitted_at: string | null;
};

export function isAdmin(user: SessionUser): boolean {
  return user.kind === "telegram" && isVerifiedAdminIdentity(user.telegramId);
}

async function addEvent(escrowId: string, actorId: string | null, action: string, fromState: string | null, toState: string, detail?: string) {
  await sql(
    `insert into escrow_events (id, escrow_id, actor_id, action, from_state, to_state, detail)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [newId("evt"), escrowId, actorId, action, fromState, toState, detail ?? null],
  );
}

async function notifyParties(escrow: EscrowRow, key: "escrowFunded" | "escrowDelivered" | "escrowDisputed" | "escrowReleased" | "escrowRefunded") {
  const users = await sql<{ id: string; telegram_id: string | null }>(
    "select id, telegram_id from users where id = $1 or id = $2",
    [escrow.buyer_id, escrow.seller_id],
  );
  for (const user of users) {
    const lang = await langForTelegramId(user.telegram_id);
    await notifyUser(user.telegram_id, `${botText(lang, key)} ${escrow.order_id}`);
  }
}

export async function ensureEscrow(orderId: string): Promise<EscrowRow> {
  const existing = await sql<EscrowRow>("select * from escrows where order_id = $1", [orderId]);
  if (existing[0]) return existing[0];
  const orders = await sql<{
    id: string;
    listing_id: string;
    buyer_id: string;
    seller_id: string;
    price_sats: number;
    status: string;
  }>("select id, listing_id, buyer_id, seller_id, price_sats, status from orders where id = $1", [orderId]);
  const order = orders[0];
  if (!order) throw new Error("not_found");
  const { feePercentForSeller } = await import("./pqm");
  const split = splitPrice(Number(order.price_sats), await feePercentForSeller(order.seller_id, splitPrice(Number(order.price_sats)).feePercent));
  const state: EscrowState =
    order.status === "payment_submitted" ? "payment_submitted"
    : order.status === "funded_locked" || order.status === "paid_pending" ? "funded_locked"
    : order.status === "delivered" ? "delivered"
    : order.status === "released" || order.status === "completed" ? "released"
    : order.status === "disputed" ? "disputed"
    : order.status === "refunded" ? "refunded"
    : order.status === "cancelled" ? "cancelled"
    : "awaiting_funding";
  const id = newId("esc");
  const inserted = await sql<{ id: string }>(
    `insert into escrows (
      id, order_id, listing_id, buyer_id, seller_id, state, price_sats, seller_sats, fee_sats, fee_percent, fee_address
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    on conflict (order_id) do nothing
    returning id`,
    [id, order.id, order.listing_id, order.buyer_id, order.seller_id, state, split.priceSats, split.sellerSats, split.feeSats, split.feePercent, split.feeAddress],
  );
  if (inserted[0]) await addEvent(inserted[0].id, null, "created", null, state, "Escrow opened");
  const created = await sql<EscrowRow>("select * from escrows where order_id = $1", [order.id]);
  if (!created[0]) throw new Error("not_found");
  return created[0];
}

async function setOrderState(orderId: string, state: EscrowState) {
  await sql("update orders set status = $2, updated_at = now() where id = $1", [orderId, state]);
}

export async function escrowTimeline(escrowId: string) {
  return sql<{ action: string; from_state: string | null; to_state: string; detail: string | null; created_at: string; actor_id: string | null }>(
    "select action, from_state, to_state, detail, created_at, actor_id from escrow_events where escrow_id = $1 order by created_at asc",
    [escrowId],
  );
}

export async function sweepAutoRelease(): Promise<void> {
  const due = await sql<EscrowRow>(
    `select * from escrows
     where state = 'delivered' and auto_release_at is not null and auto_release_at <= now()`,
  );
  for (const escrow of due) {
    await releaseEscrow(escrow, null, "auto_release");
  }
}

async function settleRelease(escrow: EscrowRow): Promise<string> {
  const feeQuote = await quoteLightning({
    lightningAddress: escrow.fee_address,
    amountSats: Number(escrow.fee_sats),
    demo: false,
  });
  const feeStatus = escrow.funding_method === "cashu" ? "manual_due" : "paid_direct";
  await sql(
    `insert into fee_ledger (id, order_id, escrow_id, amount_sats, address, status, bolt11)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [newId("fee"), escrow.order_id, escrow.id, escrow.fee_sats, escrow.fee_address, feeStatus, feeQuote.invoice],
  );
  await sql("update escrows set fee_status = $2, fee_bolt11 = $3 where id = $1", [escrow.id, feeStatus, feeQuote.invoice]);

  if (escrow.funding_method === "cashu") return "claimable";
  if (escrow.funding_method === "solana" || escrow.funding_method === "bey" || escrow.funding_method === "lightning" || escrow.funding_method === "manual") {
    return "paid_direct";
  }
  if (escrow.funding_method === "evm") return "chain_payout_pending";
  return "paid_direct";
}

export async function releaseEscrow(escrow: EscrowRow, actorId: string | null, action: string) {
  if (escrow.state !== "delivered" && escrow.state !== "disputed") throw new Error("invalid_status");
  const locked = await sql<EscrowRow>(
    `update escrows
     set state = 'released', released_at = now(), payout_status = 'releasing', updated_at = now()
     where id = $1 and state in ('delivered', 'disputed')
     returning *`,
    [escrow.id],
  );
  const current = locked[0];
  if (!current) throw new Error("already_released");
  if (current.funding_method === "cashu") {
    await sql("update mint_proofs set state = 'spent' where escrow_id = $1 and state = 'locked'", [current.id]);
  }
  const payout = await settleRelease(current);
  await sql("update escrows set payout_status = $2, updated_at = now() where id = $1 and payout_status = 'releasing'", [current.id, payout]);
  await setOrderState(current.order_id, "released");
  await addEvent(current.id, actorId, action, escrow.state, "released", `90% seller / 10% ${current.fee_address}`);
  await notifyParties({ ...current, state: "released" }, "escrowReleased");
}

export async function refundEscrow(escrow: EscrowRow, actorId: string | null) {
  if (escrow.state !== "disputed") throw new Error("invalid_status");
  const locked = await sql<EscrowRow>(
    `update escrows
     set state = 'refunded', refunded_at = now(), payout_status = 'refunding', fee_status = 'refunded', updated_at = now()
     where id = $1 and state = 'disputed'
     returning *`,
    [escrow.id],
  );
  const current = locked[0];
  if (!current) throw new Error("already_refunded");
  if (current.funding_method === "cashu") {
    await sql("update mint_proofs set state = 'spent' where escrow_id = $1 and state = 'locked'", [current.id]);
  }
  await sql(
    "update escrows set payout_status = $2, updated_at = now() where id = $1 and payout_status = 'refunding'",
    [current.id, current.funding_method === "cashu" ? "claimable" : "refund_recorded"],
  );
  await setOrderState(current.order_id, "refunded");
  await addEvent(current.id, actorId, "admin_refund", "disputed", "refunded", "Refund to buyer");
  await notifyParties({ ...current, state: "refunded" }, "escrowRefunded");
}

function canSubmitPayment(state: EscrowState): boolean {
  return state === "awaiting_funding" || state === "payment_submitted";
}

export async function submitManualPayment(escrow: EscrowRow, buyerId: string, method: string, proof: string) {
  if (escrow.buyer_id !== buyerId) throw new Error("forbidden");
  if (!canSubmitPayment(escrow.state)) throw new Error("invalid_status");
  if (method !== "bey" && method !== "lightning" && method !== "manual") throw new Error("invalid_method");
  const reference = proof.trim();
  if (/^qt_/i.test(reference)) throw new Error("quote_mismatch");
  if (method !== "manual" && reference.length < 4) throw new Error("invalid_proof");
  const note = reference || `manual:${escrow.order_id}`;
  const updated = await sql<{ id: string }>(
    `update escrows
     set state = 'payment_submitted', funding_method = $2, payment_note = $3, payment_submitted_at = now(), updated_at = now()
     where id = $1 and state in ('awaiting_funding', 'payment_submitted')
     returning id`,
    [escrow.id, method === "lightning" ? "bey" : method, note.slice(0, 500)],
  );
  if (!updated[0]) throw new Error("invalid_status");
  await sql(
    "update orders set status = 'payment_submitted', payment_method = $2, payment_proof = $3, updated_at = now() where id = $1",
    [escrow.order_id, method === "lightning" ? "bey" : method, note.slice(0, 500)],
  );
  await addEvent(escrow.id, buyerId, "payment_submitted", escrow.state, "payment_submitted", note.slice(0, 180));
}

export async function confirmManualPayment(escrow: EscrowRow, actorId: string | null, asAdmin: boolean) {
  if (!asAdmin && (!actorId || escrow.seller_id !== actorId)) throw new Error("forbidden");
  if (escrow.state !== "payment_submitted") throw new Error("invalid_status");
  const fundingRef = `manual:${escrow.id}:${escrow.payment_note ?? escrow.order_id}`.slice(0, 180);
  const reused = await sql<{ id: string }>("select id from escrows where funding_ref = $1 and id <> $2", [fundingRef, escrow.id]);
  if (reused[0]) throw new Error("proof_reused");
  const locked = await sql<{ id: string }>(
    `update escrows
     set state = 'funded_locked', funding_ref = $2, updated_at = now()
     where id = $1 and state = 'payment_submitted'
     returning id`,
    [escrow.id, fundingRef],
  );
  if (!locked[0]) throw new Error("invalid_status");
  await sql(
    "update orders set status = 'funded_locked', payment_confirmed_at = now(), updated_at = now() where id = $1",
    [escrow.order_id],
  );
  await addEvent(escrow.id, actorId, asAdmin ? "admin_confirm_payment" : "seller_confirm_payment", "payment_submitted", "funded_locked", escrow.payment_note ?? "manual");
  await notifyParties({ ...escrow, state: "funded_locked" }, "escrowFunded");
}

export async function fundEscrow(escrow: EscrowRow, buyerId: string, method: string, proof: string) {
  if (escrow.buyer_id !== buyerId) throw new Error("forbidden");
  if (!canSubmitPayment(escrow.state)) throw new Error("invalid_status");
  if (method === "bey" || method === "lightning" || method === "manual") {
    await submitManualPayment(escrow, buyerId, method, proof);
    return;
  }
  let fundingRef = proof;
  if (method === "cashu") {
    fundingRef = createHash("sha256").update(proof).digest("hex");
  } else if (method === "solana") {
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(proof)) throw new Error("invalid_solana_tx");
    const required = await requiredChainAmount(escrow);
    const reference = await ensureSolanaReference(escrow);
    const { ensureCustomerWallets } = await import("./wallets");
    const sellerWallet = await ensureCustomerWallets(escrow.seller_id);
    const created = await sql<{ created_at: string | Date }>("select created_at from orders where id = $1", [escrow.order_id]);
    const createdAt = created[0]?.created_at ? new Date(created[0].created_at).getTime() : Number.NaN;
    if (!Number.isFinite(createdAt)) throw new Error("payment_unverified");
    const { verifySolanaPayment } = await import("./payment-verify");
    const ok = await verifySolanaPayment(proof, {
      recipient: sellerWallet.solanaAddress,
      lamports: required,
      reference,
      memo: escrow.order_id,
      notBeforeMs: createdAt,
    });
    if (!ok) throw new Error("payment_unverified");
    fundingRef = proof;
  } else {
    throw new Error("invalid_method");
  }
  const reused = await sql<{ id: string }>("select id from escrows where funding_ref = $1 and id <> $2", [fundingRef, escrow.id]);
  if (reused[0]) throw new Error("proof_reused");
  let funded: Array<{ id: string }>;
  try {
    funded = await withTransaction(async () => {
      if (method === "cashu") {
        await lockCashuToken(proof, escrow.id, Number(escrow.price_sats));
      }
      const locked = await sql<{ id: string }>(
        `update escrows set state = 'funded_locked', funding_method = $2, funding_ref = $3, updated_at = now()
         where id = $1 and state in ('awaiting_funding', 'payment_submitted') returning id`,
        [escrow.id, method, fundingRef],
      );
      if (!locked[0]) throw new Error("invalid_status");
      await sql(
        "update orders set status = 'funded_locked', payment_method = $2, payment_proof = $3, updated_at = now() where id = $1",
        [escrow.order_id, method, method === "cashu" ? fundingRef : proof],
      );
      return locked;
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (
      message === "quote_issued"
      || message === "invalid_status"
      || message === "proof_spent"
      || message === "insufficient_proofs"
      || message === "invalid_cashu_token"
      || message === "invalid_proof"
      || message === "unknown_keyset"
    ) throw error;
    if (/duplicate|unique|funding_ref/i.test(message)) throw new Error("proof_reused");
    throw error;
  }
  await addEvent(escrow.id, buyerId, "fund", "awaiting_funding", "funded_locked", method);
  await notifyParties({ ...escrow, state: "funded_locked" }, "escrowFunded");
}

export async function markDelivered(escrow: EscrowRow, sellerId: string, note: string) {
  if (escrow.seller_id !== sellerId) throw new Error("forbidden");
  if (escrow.state !== "funded_locked") throw new Error("invalid_status");
  const autoRelease = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
  const delivered = await sql<{ id: string }>(
    `update escrows set state = 'delivered', delivery_note = $2, delivered_at = now(), auto_release_at = $3, updated_at = now()
     where id = $1 and state = 'funded_locked' returning id`,
    [escrow.id, note || null, autoRelease],
  );
  if (!delivered[0]) throw new Error("invalid_status");
  await setOrderState(escrow.order_id, "delivered");
  await addEvent(escrow.id, sellerId, "deliver", "funded_locked", "delivered", note || "Delivered");
  await notifyParties({ ...escrow, state: "delivered" }, "escrowDelivered");
}

export async function openDispute(escrow: EscrowRow, userId: string, reason: string) {
  if (escrow.buyer_id !== userId && escrow.seller_id !== userId) throw new Error("forbidden");
  if (escrow.state !== "funded_locked" && escrow.state !== "delivered") throw new Error("invalid_status");
  if (reason.trim().length < 4) throw new Error("reason_required");
  const disputed = await sql<{ id: string }>(
    `update escrows set state = 'disputed', dispute_reason = $2, disputed_by = $3, auto_release_at = null, updated_at = now()
     where id = $1 and state in ('funded_locked', 'delivered') returning id`,
    [escrow.id, reason.slice(0, 500), userId],
  );
  if (!disputed[0]) throw new Error("invalid_status");
  await setOrderState(escrow.order_id, "disputed");
  await addEvent(escrow.id, userId, "dispute", escrow.state, "disputed", reason.slice(0, 500));
  await notifyParties({ ...escrow, state: "disputed" }, "escrowDisputed");
}

export async function cancelEscrow(escrow: EscrowRow, buyerId: string) {
  if (escrow.buyer_id !== buyerId) throw new Error("forbidden");
  if (!canSubmitPayment(escrow.state)) throw new Error("invalid_status");
  const cancelled = await sql<{ id: string }>(
    "update escrows set state = 'cancelled', updated_at = now() where id = $1 and state in ('awaiting_funding', 'payment_submitted') returning id",
    [escrow.id],
  );
  if (!cancelled[0]) throw new Error("invalid_status");
  await setOrderState(escrow.order_id, "cancelled");
  await addEvent(escrow.id, buyerId, "cancel", "awaiting_funding", "cancelled");
}

async function platformEscrowUserId(): Promise<string> {
  const existing = await sql<{ id: string }>("select id from users where id = 'escrow_platform'");
  if (!existing[0]) {
    await sql(
      `insert into users (id, display_name, is_demo, is_seed) values ('escrow_platform', 'PQ Escrow', false, false)
       on conflict (id) do nothing`,
    );
  }
  return "escrow_platform";
}

export async function escrowWallets() {
  const { ensureCustomerWallets } = await import("./wallets");
  return ensureCustomerWallets(await platformEscrowUserId());
}

export async function ensureChainQuote(escrow: EscrowRow): Promise<{ solanaLamports: string }> {
  const rows = await sql<{ solana_lamports: string | number | null }>(
    "select solana_lamports from escrows where id = $1",
    [escrow.id],
  );
  if (rows[0]?.solana_lamports) {
    return { solanaLamports: String(rows[0].solana_lamports) };
  }
  const { quoteChainAmounts } = await import("./payment-verify");
  const quote = await quoteChainAmounts(Number(escrow.seller_sats));
  await sql(
    `update escrows set solana_lamports = $2, updated_at = now()
     where id = $1 and state in ('awaiting_funding', 'payment_submitted')`,
    [escrow.id, quote.solanaLamports],
  );
  const saved = await sql<{ solana_lamports: string | number }>(
    "select solana_lamports from escrows where id = $1",
    [escrow.id],
  );
  return { solanaLamports: String(saved[0].solana_lamports) };
}

async function requiredChainAmount(escrow: EscrowRow): Promise<bigint> {
  const quote = await ensureChainQuote(escrow);
  return BigInt(quote.solanaLamports);
}

export async function ensureSolanaReference(escrow: EscrowRow): Promise<string> {
  const rows = await sql<{ solana_reference: string | null }>(
    "select solana_reference from escrows where id = $1",
    [escrow.id],
  );
  if (rows[0]?.solana_reference) return rows[0].solana_reference;
  const { Keypair } = await import("@solana/web3.js");
  const reference = (await Keypair.generate()).publicKey.toBase58();
  await sql(
    `update escrows set solana_reference = $2, updated_at = now()
     where id = $1 and solana_reference is null`,
    [escrow.id, reference],
  );
  const saved = await sql<{ solana_reference: string | null }>(
    "select solana_reference from escrows where id = $1",
    [escrow.id],
  );
  if (!saved[0]?.solana_reference) throw new Error("payment_unverified");
  return saved[0].solana_reference;
}

export function publicEscrow(escrow: EscrowRow) {
  return {
    id: escrow.id,
    orderId: escrow.order_id,
    state: escrow.state,
    priceSats: Number(escrow.price_sats),
    sellerSats: Number(escrow.seller_sats),
    feeSats: Number(escrow.fee_sats),
    feePercent: Number(escrow.fee_percent),
    feeAddress: escrow.fee_address,
    fundingMethod: escrow.funding_method,
    deliveryNote: escrow.delivery_note,
    disputeReason: escrow.dispute_reason,
    deliveredAt: escrow.delivered_at,
    autoReleaseAt: escrow.auto_release_at,
    payoutStatus: escrow.payout_status,
    feeStatus: escrow.fee_status,
    feeBolt11: escrow.fee_bolt11,
    paymentNote: escrow.payment_note,
    paymentSubmittedAt: escrow.payment_submitted_at,
  };
}
