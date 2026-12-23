import { createHash } from "node:crypto";
import { isVerifiedAdminIdentity } from "./config";
import { sql } from "./db";
import { splitPrice } from "./fees";
import { newId } from "./ids";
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
  dev_sats?: number;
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
  payout_tx?: string | null;
  payout_error?: string | null;
  refund_tx?: string | null;
  escrow_solana_address?: string | null;
  proof_status?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  verification_method?: string | null;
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
  const split = splitPrice(Number(order.price_sats));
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
      id, order_id, listing_id, buyer_id, seller_id, state, price_sats, seller_sats, fee_sats, fee_percent, fee_address, dev_sats
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    on conflict (order_id) do nothing
    returning id`,
    [id, order.id, order.listing_id, order.buyer_id, order.seller_id, state, split.priceSats, split.sellerSats, split.feeSats, split.feePercent, split.feeAddress, split.devSats],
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
  const { creditCashuFeeVault, recordFeeSettlement, settleSolanaRelease } = await import("./fee-settlement");
  const rail = escrow.funding_method === "cashu" ? "cashu" : escrow.funding_method === "solana" ? "solana" : "bey";
  if (rail === "cashu") {
    const { adjustSats } = await import("./sats-ledger");
    const credited = await sql<{ id: string }>(
      "select id from sats_ledger where kind = 'escrow_release' and counterparty = $1 limit 1",
      [escrow.order_id],
    );
    if (!credited[0]) {
      await adjustSats(escrow.seller_id, Number(escrow.seller_sats), "escrow", "escrow_release", escrow.order_id, "88% Cashu release");
    }
    await creditCashuFeeVault(escrow.order_id, Number(escrow.fee_sats), "cashu_fee");
    await creditCashuFeeVault(escrow.order_id, Number(escrow.dev_sats ?? 0), "cashu_dev");
    await recordFeeSettlement({
      orderId: escrow.order_id,
      escrowId: escrow.id,
      amountSats: Number(escrow.fee_sats),
      rail: "cashu",
      destination: "cashu-fee-vault",
      proof: escrow.funding_ref,
      status: "auto_settled",
      kind: "platform_fee",
    });
    if (Number(escrow.dev_sats ?? 0) > 0) {
      await recordFeeSettlement({
        orderId: escrow.order_id,
        escrowId: escrow.id,
        amountSats: Number(escrow.dev_sats ?? 0),
        rail: "cashu",
        destination: "cashu-fee-vault",
        proof: escrow.funding_ref,
        status: "auto_settled",
        kind: "dev_fund",
      });
    }
    await sql("update escrows set fee_status = 'auto_settled' where id = $1", [escrow.id]);
    return "auto_settled";
  }
  if (rail === "solana") {
    const payout = await settleSolanaRelease(escrow);
    return payout.status;
  }
  const { ADMIN_FEE_DESTINATION } = await import("./donations");
  await recordFeeSettlement({
    orderId: escrow.order_id,
    escrowId: escrow.id,
    amountSats: Number(escrow.fee_sats),
    rail: "bey",
    destination: ADMIN_FEE_DESTINATION,
    proof: escrow.payment_note || escrow.funding_ref,
    status: "auto_settled",
    kind: "platform_fee",
  });
  if (Number(escrow.dev_sats ?? 0) > 0) {
    await recordFeeSettlement({
      orderId: escrow.order_id,
      escrowId: escrow.id,
      amountSats: Number(escrow.dev_sats ?? 0),
      rail: "bey",
      destination: ADMIN_FEE_DESTINATION,
      proof: escrow.payment_note || escrow.funding_ref,
      status: "auto_settled",
      kind: "dev_fund",
    });
  }
  await sql("update escrows set fee_status = 'auto_settled' where id = $1", [escrow.id]);
  await addEvent(escrow.id, null, "fee_settled", escrow.state, escrow.state, ADMIN_FEE_DESTINATION);
  return "paid_direct";
}

export async function retrySolanaPayout(escrow: EscrowRow): Promise<string> {
  if (escrow.funding_method !== "solana") throw new Error("invalid_method");
  if (escrow.state !== "released" && escrow.state !== "refunded") throw new Error("invalid_status");
  if (escrow.payout_status === "auto_settled" || escrow.payout_status === "refund_sent") throw new Error("already_released");
  const { settleSolanaRelease, settleSolanaRefund } = await import("./fee-settlement");
  const payout = escrow.state === "refunded" ? await settleSolanaRefund(escrow) : await settleSolanaRelease(escrow);
  await sql("update escrows set payout_status = $2, updated_at = now() where id = $1", [escrow.id, payout.status]);
  if (payout.status === "payout_failed" || payout.status === "refund_failed") throw new Error(payout.error || "payout_failed");
  return payout.status;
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
  let payout = "payout_failed";
  try {
    payout = await settleRelease(current);
  } catch (error) {
    const message = error instanceof Error ? error.message : "payout_failed";
    await sql("update escrows set payout_error = $2, updated_at = now() where id = $1", [current.id, message.slice(0, 300)]);
    await addEvent(current.id, actorId, "payout_failed", "released", "released", message.slice(0, 300));
  }
  await sql("update escrows set payout_status = $2, updated_at = now() where id = $1 and payout_status = 'releasing'", [current.id, payout]);
  await setOrderState(current.order_id, "released");
  await addEvent(current.id, actorId, action, escrow.state, "released", `88% seller / 10% fee / 2% development · ${current.fee_address}`);
  await notifyParties({ ...current, state: "released" }, "escrowReleased");
}

export async function refundEscrow(escrow: EscrowRow, actorId: string | null) {
  if (escrow.state !== "disputed" && escrow.state !== "funded_locked" && escrow.state !== "delivered") throw new Error("invalid_status");
  const locked = await sql<EscrowRow>(
    `update escrows
     set state = 'refunded', refunded_at = now(), payout_status = 'refunding', fee_status = 'refunded', updated_at = now()
     where id = $1 and state in ('disputed', 'funded_locked', 'delivered')
     returning *`,
    [escrow.id],
  );
  const current = locked[0];
  if (!current) throw new Error("already_refunded");
  if (current.funding_method === "cashu") {
    await sql("update mint_proofs set state = 'spent' where escrow_id = $1 and state = 'locked'", [current.id]);
  }
  let refundStatus = current.funding_method === "cashu" ? "claimable" : "refund_recorded";
  if (current.funding_method === "cashu") {
    const { adjustSats } = await import("./sats-ledger");
    await adjustSats(current.buyer_id, Number(current.price_sats), "escrow", "escrow_refund", current.order_id, "Cashu refund");
    refundStatus = "auto_settled";
  } else if (current.funding_method === "solana") {
    try {
      const { settleSolanaRefund } = await import("./fee-settlement");
      refundStatus = (await settleSolanaRefund(current)).status;
    } catch (error) {
      const message = error instanceof Error ? error.message : "refund_failed";
      await sql("update escrows set payout_error = $2, updated_at = now() where id = $1", [current.id, message.slice(0, 300)]);
      await addEvent(current.id, actorId, "refund_failed", "refunded", "refunded", message.slice(0, 300));
      refundStatus = "refund_failed";
    }
  }
  await sql(
    "update escrows set payout_status = $2, updated_at = now() where id = $1 and payout_status = 'refunding'",
    [current.id, refundStatus],
  );
  await setOrderState(current.order_id, "refunded");
  await addEvent(current.id, actorId, "admin_refund", escrow.state, "refunded", "Refund to buyer");
  await notifyParties({ ...current, state: "refunded" }, "escrowRefunded");
}

function canSubmitPayment(state: EscrowState): boolean {
  return state === "awaiting_funding" || state === "payment_submitted";
}

const TRIVIAL_PROOFS = new Set(["test", "paid", "done", "sent", "ok", "okay", "yes", "manual", "payment", "transferred", "zaplacono", "bezahlt", "oplacono"]);

function validateManualProof(method: string, rawProof: string): string {
  const reference = rawProof.replace(/[\r\n\t]+/g, " ").trim();
  if (!reference || reference.length < 8 || reference.length > 500) throw new Error("invalid_proof");
  if (/^qt_/i.test(reference)) throw new Error("quote_mismatch");
  const lower = reference.toLowerCase();
  if (TRIVIAL_PROOFS.has(lower)) throw new Error("invalid_proof");
  if (/^(.)\1+$/.test(reference.replace(/\s+/g, ""))) throw new Error("invalid_proof");

  if (method === "xmr" || method === "btc") {
    if (!/^[0-9a-f]{64}$/i.test(reference)) throw new Error("invalid_tx_hash");
    return reference.toLowerCase();
  }
  if (method === "bey" || method === "lightning") {
    const isHex64 = /^[0-9a-f]{64}$/i.test(reference);
    const isBolt11 = /^ln(?:bc|tb|bcrt)[0-9a-z]{20,500}$/i.test(reference);
    const isStructuredRef = /^[A-Za-z0-9_.:/@-]{12,200}$/.test(reference) && /[0-9a-f]/i.test(reference);
    if (!isHex64 && !isBolt11 && !isStructuredRef) throw new Error("invalid_proof");
    return reference;
  }
  if (method === "cake_pay") {
    if (!/^[A-Za-z0-9_.:#-]{8,160}$/.test(reference) || !/\d/.test(reference)) throw new Error("invalid_proof");
    return reference;
  }
  if (method === "manual") {
    if (reference.length > 200 || !/[0-9]/.test(reference)) throw new Error("invalid_proof");
    return reference;
  }
  throw new Error("invalid_method");
}

export async function submitManualPayment(escrow: EscrowRow, buyerId: string, method: string, proof: string) {
  if (escrow.buyer_id !== buyerId) throw new Error("forbidden");
  if (!canSubmitPayment(escrow.state)) throw new Error("invalid_status");
  if (
    method !== "bey"
    && method !== "lightning"
    && method !== "manual"
    && method !== "xmr"
    && method !== "btc"
    && method !== "cake_pay"
  ) {
    throw new Error("invalid_method");
  }
  const normalizedMethod = method === "lightning" ? "bey" : method;
  const note = validateManualProof(method, proof);
  const duplicate = await sql<{ id: string }>(
    "select id from escrows where (payment_note = $1 or funding_ref = $1) and id <> $2 limit 1",
    [note, escrow.id],
  );
  if (duplicate[0]) throw new Error("proof_reused");

  const updated = await sql<{ id: string }>(
    `update escrows
     set state = 'payment_submitted',
         funding_method = $2,
         payment_note = $3,
         payment_submitted_at = now(),
         proof_status = 'pending_verification',
         verified_by = null,
         verified_at = null,
         verification_method = null,
         updated_at = now()
     where id = $1 and state in ('awaiting_funding', 'payment_submitted')
     returning id`,
    [escrow.id, normalizedMethod, note.slice(0, 500)],
  );
  if (!updated[0]) throw new Error("invalid_status");
  await sql(
    `update orders
     set status = 'payment_submitted',
         payment_method = $2,
         payment_proof = $3,
         proof_status = 'pending_verification',
         verified_by = null,
         verified_at = null,
         verification_method = null,
         updated_at = now()
     where id = $1`,
    [escrow.order_id, normalizedMethod, note.slice(0, 500)],
  );
  await addEvent(escrow.id, buyerId, "payment_submitted", escrow.state, "payment_submitted", `unverified_manual_proof:${note.slice(0, 140)}`);
}

export async function confirmManualPayment(
  escrow: EscrowRow,
  actorId: string | null,
  asAdmin: boolean,
  options?: { confirmedReceiptInWallet?: boolean; verificationNote?: string },
) {
  if (!asAdmin && (!actorId || escrow.seller_id !== actorId || escrow.buyer_id === actorId)) {
    throw new Error("forbidden");
  }
  if (options?.confirmedReceiptInWallet !== true) {
    throw new Error("verification_acknowledgement_required");
  }
  if (asAdmin) {
    if (escrow.state !== "payment_submitted" && escrow.state !== "awaiting_funding") throw new Error("invalid_status");
  } else {
    if (escrow.state !== "payment_submitted") throw new Error("invalid_status");
    if (!escrow.payment_note || escrow.payment_note.trim().length < 8) throw new Error("invalid_proof");
  }
  const fundingRef = `manual:${escrow.id}:${escrow.payment_note ?? escrow.order_id}`.slice(0, 180);
  const reused = await sql<{ id: string }>("select id from escrows where funding_ref = $1 and id <> $2", [fundingRef, escrow.id]);
  if (reused[0]) throw new Error("proof_reused");
  const verifier = actorId ?? "admin";
  const verificationMethod = asAdmin ? "manual_admin" : "manual_seller";
  const locked = await sql<{ id: string }>(
    `update escrows
     set state = 'funded_locked',
         funding_method = coalesce(funding_method, 'manual'),
         funding_ref = $2,
         proof_status = 'verified_manual',
         verified_by = $3,
         verified_at = now(),
         verification_method = $4,
         updated_at = now()
     where id = $1 and state in ('payment_submitted', 'awaiting_funding')
     returning id`,
    [escrow.id, fundingRef, verifier, verificationMethod],
  );
  if (!locked[0]) throw new Error("invalid_status");
  await sql(
    `update orders
     set status = 'funded_locked',
         payment_confirmed_at = now(),
         proof_status = 'verified_manual',
         verified_by = $2,
         verified_at = now(),
         verification_method = $3,
         updated_at = now()
     where id = $1`,
    [escrow.order_id, verifier, verificationMethod],
  );
  const detail = [
    `verified_by:${verifier}`,
    `method:${verificationMethod}`,
    escrow.payment_note ? `ref:${escrow.payment_note.slice(0, 100)}` : "",
    options.verificationNote ? `note:${options.verificationNote.slice(0, 120)}` : "",
  ].filter(Boolean).join(" · ");
  await addEvent(escrow.id, actorId, asAdmin ? "admin_confirm_payment" : "seller_confirm_payment", escrow.state, "funded_locked", detail);
  await notifyParties({ ...escrow, state: "funded_locked" }, "escrowFunded");
}

export async function fundEscrow(escrow: EscrowRow, buyerId: string, method: string, proof: string) {
  if (escrow.buyer_id !== buyerId) throw new Error("forbidden");
  if (!canSubmitPayment(escrow.state)) throw new Error("invalid_status");
  if (method === "bey" || method === "lightning" || method === "manual" || method === "xmr" || method === "btc" || method === "cake_pay") {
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
    const escrowWallet = await escrowWallets();
    const created = await sql<{ created_at: string | Date }>("select created_at from orders where id = $1", [escrow.order_id]);
    const createdAt = created[0]?.created_at ? new Date(created[0].created_at).getTime() : Number.NaN;
    if (!Number.isFinite(createdAt)) throw new Error("payment_unverified");
    const { splitLamports, verifySolanaEscrowPayment } = await import("./payment-verify");
    const { feeWalletAddress, devFundWalletAddress, recordFeeSettlement } = await import("./fee-settlement");
    const split = splitLamports(required, Number(escrow.fee_sats), Number(escrow.price_sats), Number(escrow.dev_sats ?? 0));
    const adminAddress = await feeWalletAddress();
    const devAddress = await devFundWalletAddress();
    const mode = await verifySolanaEscrowPayment(proof, {
      escrowAddress: escrowWallet.solanaAddress,
      adminAddress,
      devAddress,
      sellerLamports: split.sellerLamports,
      feeLamports: split.feeLamports,
      devLamports: split.devLamports,
      totalLamports: required,
      reference,
      memo: escrow.order_id,
      notBeforeMs: createdAt,
    });
    if (!mode) throw new Error("payment_unverified");
    await sql(
      `update escrows set solana_funding_mode = $2, seller_lamports = $3, fee_lamports = $4, dev_lamports = $5, escrow_solana_address = $6, updated_at = now() where id = $1`,
      [escrow.id, mode, split.sellerLamports.toString(), split.feeLamports.toString(), split.devLamports.toString(), escrowWallet.solanaAddress],
    );
    if (mode === "split") {
      const { formatChainAmount } = await import("./payment-verify");
      await recordFeeSettlement({
        orderId: escrow.order_id,
        escrowId: escrow.id,
        amountSats: Number(escrow.fee_sats),
        rail: "solana",
        destination: adminAddress,
        proof,
        solAmount: formatChainAmount(split.feeLamports.toString(), 9),
        status: "auto_settled",
        kind: "platform_fee",
      });
      if (split.devLamports > 0n) {
        await recordFeeSettlement({
          orderId: escrow.order_id,
          escrowId: escrow.id,
          amountSats: Number(escrow.dev_sats ?? 0),
          rail: "solana",
          destination: devAddress,
          proof,
          solAmount: formatChainAmount(split.devLamports.toString(), 9),
          status: "auto_settled",
          kind: "dev_fund",
        });
      }
      await sql("update escrows set fee_status = 'auto_settled', fee_tx = $2 where id = $1", [escrow.id, proof]);
    }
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
      const autoProofStatus = method === "solana" ? "verified_onchain" : "verified_cashu";
      const autoMethod = method === "solana" ? "solana_rpc" : "cashu_mint";
      const locked = await sql<{ id: string }>(
        `update escrows
         set state = 'funded_locked',
             funding_method = $2,
             funding_ref = $3,
             proof_status = $4,
             verified_by = 'system',
             verified_at = now(),
             verification_method = $5,
             updated_at = now()
         where id = $1 and state in ('awaiting_funding', 'payment_submitted') returning id`,
        [escrow.id, method, fundingRef, autoProofStatus, autoMethod],
      );
      if (!locked[0]) throw new Error("invalid_status");
      await sql(
        `update orders
         set status = 'funded_locked',
             payment_method = $2,
             payment_proof = $3,
             proof_status = $4,
             verified_by = 'system',
             verified_at = now(),
             verification_method = $5,
             updated_at = now()
         where id = $1`,
        [escrow.order_id, method, method === "cashu" ? fundingRef : proof, autoProofStatus, autoMethod],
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

export async function markDelivered(escrow: EscrowRow, sellerId: string, note: string, asAdmin = false) {
  if (!asAdmin && escrow.seller_id !== sellerId) throw new Error("forbidden");
  if (escrow.state !== "funded_locked") throw new Error("invalid_status");
  const autoRelease = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
  const delivered = await sql<{ id: string }>(
    `update escrows set state = 'delivered', delivery_note = $2, delivered_at = now(), auto_release_at = $3, updated_at = now()
     where id = $1 and state = 'funded_locked' returning id`,
    [escrow.id, note || null, autoRelease],
  );
  if (!delivered[0]) throw new Error("invalid_status");
  await setOrderState(escrow.order_id, "delivered");
  await addEvent(escrow.id, sellerId, asAdmin ? "admin_deliver" : "deliver", "funded_locked", "delivered", note || "Delivered");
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

export async function cancelEscrow(escrow: EscrowRow, buyerId: string, asAdmin = false) {
  if (!asAdmin && escrow.buyer_id !== buyerId) throw new Error("forbidden");
  if (!canSubmitPayment(escrow.state)) throw new Error("invalid_status");
  const cancelled = await sql<{ id: string }>(
    "update escrows set state = 'cancelled', updated_at = now() where id = $1 and state in ('awaiting_funding', 'payment_submitted') returning id",
    [escrow.id],
  );
  if (!cancelled[0]) throw new Error("invalid_status");
  await setOrderState(escrow.order_id, "cancelled");
  await addEvent(escrow.id, buyerId, asAdmin ? "admin_cancel" : "cancel", escrow.state, "cancelled");
}

export async function adminOpenDispute(escrow: EscrowRow, actorId: string | null, reason: string) {
  if (escrow.state !== "funded_locked" && escrow.state !== "delivered" && escrow.state !== "payment_submitted") throw new Error("invalid_status");
  const note = reason.trim();
  if (note.length < 4) throw new Error("reason_required");
  const disputed = await sql<{ id: string }>(
    `update escrows set state = 'disputed', dispute_reason = $2, disputed_by = $3, auto_release_at = null, updated_at = now()
     where id = $1 and state in ('funded_locked', 'delivered', 'payment_submitted') returning id`,
    [escrow.id, note.slice(0, 500), actorId],
  );
  if (!disputed[0]) throw new Error("invalid_status");
  await setOrderState(escrow.order_id, "disputed");
  await addEvent(escrow.id, actorId, "admin_dispute", escrow.state, "disputed", note.slice(0, 500));
  await notifyParties({ ...escrow, state: "disputed" }, "escrowDisputed");
}

export async function addAdminNote(escrow: EscrowRow, actorId: string | null, note: string) {
  const detail = note.trim();
  if (detail.length < 2) throw new Error("note_required");
  await addEvent(escrow.id, actorId, "admin_note", escrow.state, escrow.state, detail.slice(0, 500));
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
  const { escrowKeyStatus, liveEscrowPublicKey } = await import("./solana-escrow");
  const liveAddress = await liveEscrowPublicKey();
  const status = await escrowKeyStatus();
  if (liveAddress) {
    return { solanaAddress: liveAddress, status, live: true as const };
  }
  const { ensureCustomerWallets } = await import("./wallets");
  const custodial = await ensureCustomerWallets(await platformEscrowUserId());
  return { solanaAddress: custodial.solanaAddress, status, live: false as const };
}

export async function ensureChainQuote(escrow: EscrowRow): Promise<{ solanaLamports: string }> {
  const wallet = await escrowWallets();
  await sql(
    `update escrows set escrow_solana_address = case when state = 'awaiting_funding' then $2 else coalesce(escrow_solana_address, $2) end, updated_at = now()
     where id = $1 and state in ('awaiting_funding', 'payment_submitted')`,
    [escrow.id, wallet.solanaAddress],
  );
  const rows = await sql<{ solana_lamports: string | number | null }>(
    "select solana_lamports from escrows where id = $1",
    [escrow.id],
  );
  if (rows[0]?.solana_lamports) {
    return { solanaLamports: String(rows[0].solana_lamports) };
  }
  const { quoteChainAmounts } = await import("./payment-verify");
  const quote = await quoteChainAmounts(Number(escrow.price_sats));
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
    devSats: Number(escrow.dev_sats ?? 0),
    ownerSats: Number(escrow.fee_sats) + Number(escrow.dev_sats ?? 0),
    feePercent: Number(escrow.fee_percent),
    feeAddress: escrow.fee_address,
    fundingMethod: escrow.funding_method,
    fundingRef: escrow.funding_ref,
    deliveryNote: escrow.delivery_note,
    disputeReason: escrow.dispute_reason,
    deliveredAt: escrow.delivered_at,
    autoReleaseAt: escrow.auto_release_at,
    payoutStatus: escrow.payout_status,
    payoutTx: escrow.payout_tx ?? null,
    payoutSolscan: escrow.payout_tx ? `https://solscan.io/tx/${escrow.payout_tx}` : null,
    fundingSolscan: escrow.funding_method === "solana" && escrow.funding_ref ? `https://solscan.io/tx/${escrow.funding_ref}` : null,
    refundTx: escrow.refund_tx ?? null,
    refundSolscan: escrow.refund_tx ? `https://solscan.io/tx/${escrow.refund_tx}` : null,
    escrowSolanaAddress: escrow.escrow_solana_address ?? null,
    payoutError: escrow.payout_error ?? null,
    feeStatus: escrow.fee_status,
    feeBolt11: escrow.fee_bolt11,
    paymentNote: escrow.payment_note,
    paymentSubmittedAt: escrow.payment_submitted_at,
    proofStatus: escrow.proof_status ?? (escrow.state === "payment_submitted" ? "pending_verification" : "none"),
    verifiedBy: escrow.verified_by ?? null,
    verifiedAt: escrow.verified_at ?? null,
    verificationMethod: escrow.verification_method ?? null,
  };
}
