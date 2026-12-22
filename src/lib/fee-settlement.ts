import { PublicKey } from "@solana/web3.js";
import { OWNER_TELEGRAM_ID } from "./config";
import { sql } from "./db";
import { platformFeeAddress } from "./fees";
import { newId } from "./ids";
import { adjustSats } from "./sats-ledger";
import { ensureCustomerWallets } from "./wallets";
import type { EscrowRow } from "./escrow";
import { sweepEscrowSplit } from "./custodial";
import { formatChainAmount, quoteChainAmounts, splitLamports } from "./payment-verify";
import { configuredSolanaAddress, solscanTxUrl } from "./solana-escrow";
import { fiatForSats, getRates } from "./rates";

const ADMIN_SOLANA_KEY = "admin_solana_address";

export { splitLamports } from "./payment-verify";

export function isSolanaAddress(value: string): boolean {
  try {
    return new PublicKey(value).toBase58() === value;
  } catch {
    return false;
  }
}

async function readSetting(key: string): Promise<string> {
  const rows = await sql<{ value: string }>("select value from mint_state where key = $1", [key]);
  return rows[0]?.value?.trim() ?? "";
}

async function writeSetting(key: string, value: string): Promise<void> {
  await sql(
    `insert into mint_state (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, value],
  );
}

export async function ownerUserId(): Promise<string | null> {
  const rows = await sql<{ id: string }>("select id from users where telegram_id = $1 limit 1", [OWNER_TELEGRAM_ID]);
  return rows[0]?.id ?? null;
}

export async function feeWalletAddress(): Promise<string> {
  const configured = configuredSolanaAddress("SOLANA_FEE_WALLET_ADDRESS");
  if (configured) return configured;
  return adminSolanaAddress();
}

export async function devFundWalletAddress(): Promise<string> {
  const configured = configuredSolanaAddress("SOLANA_DEV_FUND_WALLET_ADDRESS");
  if (configured) return configured;
  return feeWalletAddress();
}

export async function adminSolanaAddress(): Promise<string> {
  const configured = configuredSolanaAddress("SOLANA_FEE_WALLET_ADDRESS");
  if (configured) return configured;
  const stored = await readSetting(ADMIN_SOLANA_KEY);
  const { escrowWallets } = await import("./escrow");
  const escrowAddress = (await escrowWallets()).solanaAddress;
  if (stored && isSolanaAddress(stored) && stored !== escrowAddress) return stored;
  const ownerId = await ownerUserId();
  if (ownerId) {
    const wallet = await ensureCustomerWallets(ownerId);
    if (wallet.solanaAddress) return wallet.solanaAddress;
  }
  await sql(
    `insert into users (id, display_name, is_demo, is_seed)
     values ('fee_admin', 'Admin Fee Vault', false, false)
     on conflict (id) do nothing`,
  );
  const feeWallet = await ensureCustomerWallets("fee_admin");
  return feeWallet.solanaAddress;
}

export async function saveAdminSolanaAddress(address: string): Promise<string> {
  const trimmed = address.trim();
  if (!isSolanaAddress(trimmed)) throw new Error("invalid_destination");
  await writeSetting(ADMIN_SOLANA_KEY, trimmed);
  return trimmed;
}

export async function recordFeeSettlement(input: {
  orderId: string;
  escrowId: string;
  amountSats: number;
  rail: string;
  destination: string;
  proof?: string | null;
  solAmount?: string | null;
  status?: string;
  kind?: string;
}): Promise<void> {
  const kind = input.kind ?? "platform_fee";
  const existing = await sql<{ id: string }>("select id from fee_ledger where order_id = $1 and coalesce(kind, 'platform_fee') = $2 limit 1", [input.orderId, kind]);
  const status = input.status ?? "auto_settled";
  if (existing[0]) {
    await sql(
      `update fee_ledger
       set amount_sats = $2, address = $3, status = $4, rail = $5, destination = $6, proof = $7, sol_amount = $8, settled_at = now()
       where id = $1`,
      [existing[0].id, input.amountSats, input.destination, status, input.rail, input.destination, input.proof ?? null, input.solAmount ?? null],
    );
    return;
  }
  await sql(
    `insert into fee_ledger (id, order_id, escrow_id, amount_sats, address, status, rail, destination, proof, sol_amount, settled_at, kind)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now(), $11)`,
    [newId("fee"), input.orderId, input.escrowId, input.amountSats, input.destination, status, input.rail, input.destination, input.proof ?? null, input.solAmount ?? null, kind],
  );
}

export async function creditCashuFeeVault(orderId: string, amountSats: number, kind = "cashu_fee"): Promise<number> {
  if (!Number.isInteger(amountSats) || amountSats <= 0) return 0;
  const already = await sql<{ id: string }>(
    "select id from fee_vault_ledger where order_id = $1 and kind = $2 limit 1",
    [orderId, kind],
  );
  if (already[0]) {
    const current = await sql<{ cashu_sats: string | number }>("select cashu_sats from fee_vault where id = 'admin'");
    return Number(current[0]?.cashu_sats ?? 0);
  }
  await sql("insert into fee_vault (id, cashu_sats) values ('admin', 0) on conflict (id) do nothing");
  const rows = await sql<{ cashu_sats: string | number }>(
    "update fee_vault set cashu_sats = cashu_sats + $1, updated_at = now() where id = 'admin' returning cashu_sats",
    [amountSats],
  );
  const balance = Number(rows[0]?.cashu_sats ?? amountSats);
  await sql(
    `insert into fee_vault_ledger (id, order_id, delta_sats, balance_after, kind, note)
     values ($1, $2, $3, $4, $5, $6)`,
    [newId("fvl"), orderId, amountSats, balance, kind, kind === "cashu_dev" ? "2% Cashu development fund" : "10% Cashu fee"],
  );
  return balance;
}

export async function claimCashuFeeVault(actor: string): Promise<{ claimedSats: number; balance: number }> {
  const rows = await sql<{ cashu_sats: string | number }>("select cashu_sats from fee_vault where id = 'admin'");
  const claimed = Number(rows[0]?.cashu_sats ?? 0);
  if (claimed <= 0) return { claimedSats: 0, balance: 0 };
  const ownerId = await ownerUserId();
  if (!ownerId) throw new Error("admin_wallet_missing");
  const locked = await sql<{ cashu_sats: string | number }>(
    "update fee_vault set cashu_sats = 0, updated_at = now() where id = 'admin' and cashu_sats = $1 returning cashu_sats",
    [claimed],
  );
  if (!locked[0]) throw new Error("already_claimed");
  await adjustSats(ownerId, claimed, actor, "fee_vault_claim", undefined, "Cashu fee vault claim");
  await sql(
    `insert into fee_vault_ledger (id, order_id, delta_sats, balance_after, kind, note)
     values ($1, null, $2, 0, 'claim', $3)`,
    [newId("fvl"), -claimed, actor],
  );
  return { claimedSats: claimed, balance: 0 };
}

export async function feeVaultSummary() {
  const vault = await sql<{ cashu_sats: string | number }>("select cashu_sats from fee_vault where id = 'admin'");
  const totals = await sql<{ total: string; count: string; settled: string; fee_total: string; dev_total: string }>(
    `select coalesce(sum(amount_sats), 0)::text as total,
            count(*)::text as count,
            coalesce(sum(case when status = 'auto_settled' then amount_sats else 0 end), 0)::text as settled,
            coalesce(sum(case when coalesce(kind, 'platform_fee') = 'platform_fee' then amount_sats else 0 end), 0)::text as fee_total,
            coalesce(sum(case when kind = 'dev_fund' then amount_sats else 0 end), 0)::text as dev_total
     from fee_ledger`,
  );
  const rates = await getRates();
  const totalSats = Number(totals[0]?.total ?? 0);
  return {
    adminSolanaAddress: await adminSolanaAddress(),
    beyFeeAddress: platformFeeAddress(),
    cashuVaultSats: Number(vault[0]?.cashu_sats ?? 0),
    cashuVaultFiat: fiatForSats(Number(vault[0]?.cashu_sats ?? 0), rates),
    feeTotalSats: Number(totals[0]?.fee_total ?? 0),
    devTotalSats: Number(totals[0]?.dev_total ?? 0),
    ownerTotalSats: totalSats,
    feeSettledSats: Number(totals[0]?.settled ?? 0),
    feeCount: Number(totals[0]?.count ?? 0),
    feeFiat: fiatForSats(Number(totals[0]?.fee_total ?? 0), rates),
    devFiat: fiatForSats(Number(totals[0]?.dev_total ?? 0), rates),
    ownerFiat: fiatForSats(totalSats, rates),
    ...(await solTotals(Number(totals[0]?.fee_total ?? 0), Number(totals[0]?.dev_total ?? 0))),
  };
}

async function solTotals(feeSats: number, devSats: number): Promise<{ feeSol: string | null; devSol: string | null; ownerSol: string | null }> {
  try {
    const feeLamports = feeSats > 0 ? BigInt((await quoteChainAmounts(feeSats)).solanaLamports) : 0n;
    const devLamports = devSats > 0 ? BigInt((await quoteChainAmounts(devSats)).solanaLamports) : 0n;
    const show = (value: bigint) => (value > 0n ? formatChainAmount(value.toString(), 9) : null);
    return { feeSol: show(feeLamports), devSol: show(devLamports), ownerSol: show(feeLamports + devLamports) };
  } catch {
    return { feeSol: null, devSol: null, ownerSol: null };
  }
}

async function addPayoutEvent(escrow: EscrowRow, action: string, detail: string) {
  await sql(
    `insert into escrow_events (id, escrow_id, actor_id, action, from_state, to_state, detail)
     values ($1, $2, null, $3, $4, $4, $5)`,
    [newId("evt"), escrow.id, action, escrow.state, detail.slice(0, 500)],
  );
}

export async function settleSolanaRelease(escrow: EscrowRow): Promise<{ status: string; signature: string | null; error: string | null }> {
  const quote = await sql<{ solana_lamports: string | null; seller_lamports: string | null; fee_lamports: string | null; dev_lamports: string | null; solana_funding_mode: string | null }>(
    "select solana_lamports, seller_lamports, fee_lamports, dev_lamports, solana_funding_mode from escrows where id = $1",
    [escrow.id],
  );
  let total = BigInt(quote[0]?.solana_lamports || "0");
  if (total <= 0n && Number(escrow.price_sats) > 0) {
    const fallback = await quoteChainAmounts(Number(escrow.price_sats));
    total = BigInt(fallback.solanaLamports);
  }
  const split = splitLamports(total, Number(escrow.fee_sats), Number(escrow.price_sats), Number(escrow.dev_sats ?? 0));
  const sellerLamports = BigInt(quote[0]?.seller_lamports || split.sellerLamports.toString());
  const feeLamports = BigInt(quote[0]?.fee_lamports || split.feeLamports.toString());
  const devLamports = BigInt(quote[0]?.dev_lamports || split.devLamports.toString());
  const ownerLamports = feeLamports + devLamports;
  const mode = quote[0]?.solana_funding_mode === "split" ? "split" : "full";
  const seller = await ensureCustomerWallets(escrow.seller_id);
  const feeAddress = await feeWalletAddress();
  const devAddress = await devFundWalletAddress();
  const deposit = await sql<{ escrow_solana_address: string | null }>("select escrow_solana_address from escrows where id = $1", [escrow.id]);
  const transfers = [{ destination: seller.solanaAddress, lamports: sellerLamports }];
  if (mode !== "split" && feeLamports > 0n) transfers.push({ destination: feeAddress, lamports: feeLamports });
  if (mode !== "split" && devLamports > 0n) transfers.push({ destination: devAddress, lamports: devLamports });
  try {
    const signature = await sweepEscrowSplit(transfers, escrow.order_id, deposit[0]?.escrow_solana_address);
    await sql(
      "update escrows set payout_tx = $2, payout_error = null, fee_tx = coalesce(fee_tx, $2), updated_at = now() where id = $1",
      [escrow.id, signature],
    );
    await recordFeeSettlement({
      orderId: escrow.order_id,
      escrowId: escrow.id,
      amountSats: Number(escrow.fee_sats),
      rail: "solana",
      destination: feeAddress,
      proof: signature,
      solAmount: formatChainAmount(feeLamports.toString(), 9),
      status: "auto_settled",
      kind: "platform_fee",
    });
    if (Number(escrow.dev_sats ?? 0) > 0) {
      await recordFeeSettlement({
        orderId: escrow.order_id,
        escrowId: escrow.id,
        amountSats: Number(escrow.dev_sats ?? 0),
        rail: "solana",
        destination: devAddress,
        proof: signature,
        solAmount: formatChainAmount(devLamports.toString(), 9),
        status: "auto_settled",
        kind: "dev_fund",
      });
    }
    await addPayoutEvent(escrow, "solana_payout", `88% seller / 10% fee / 2% development · ${signature} · ${solscanTxUrl(signature)}`);
    return { status: "auto_settled", signature, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "payout_failed";
    await sql("update escrows set payout_error = $2, updated_at = now() where id = $1", [escrow.id, message.slice(0, 300)]);
    await addPayoutEvent(escrow, "solana_payout_failed", message);
    return { status: "payout_failed", signature: null, error: message };
  }
}

export async function settleSolanaRefund(escrow: EscrowRow): Promise<{ status: string; signature: string | null; error: string | null }> {
  const quote = await sql<{ solana_lamports: string | null; seller_lamports: string | null; solana_funding_mode: string | null }>(
    "select solana_lamports, seller_lamports, solana_funding_mode from escrows where id = $1",
    [escrow.id],
  );
  const refundLamports = quote[0]?.solana_funding_mode === "split"
    ? BigInt(quote[0]?.seller_lamports || "0")
    : BigInt(quote[0]?.solana_lamports || "0");
  if (refundLamports <= 0n) return { status: "refund_recorded", signature: null, error: null };
  const buyer = await ensureCustomerWallets(escrow.buyer_id);
  const deposit = await sql<{ escrow_solana_address: string | null }>("select escrow_solana_address from escrows where id = $1", [escrow.id]);
  try {
    const signature = await sweepEscrowSplit([{ destination: buyer.solanaAddress, lamports: refundLamports }], escrow.order_id, deposit[0]?.escrow_solana_address, { deductFeeOnRefund: true });
    await sql("update escrows set payout_tx = $2, refund_tx = $2, payout_error = null, updated_at = now() where id = $1", [escrow.id, signature]);
    await addPayoutEvent(escrow, "solana_refund", `${signature} · ${solscanTxUrl(signature)}`);
    return { status: "refund_sent", signature, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "refund_failed";
    await sql("update escrows set payout_error = $2, updated_at = now() where id = $1", [escrow.id, message.slice(0, 300)]);
    await addPayoutEvent(escrow, "solana_refund_failed", message);
    return { status: "refund_failed", signature: null, error: message };
  }
}

export async function customSplitSolana(
  escrow: EscrowRow,
  amounts: { sellerLamports: bigint; feeLamports: bigint; devLamports: bigint; refundLamports: bigint },
): Promise<string> {
  const seller = await ensureCustomerWallets(escrow.seller_id);
  const buyer = await ensureCustomerWallets(escrow.buyer_id);
  const feeAddress = await feeWalletAddress();
  const devAddress = await devFundWalletAddress();
  const deposit = await sql<{ escrow_solana_address: string | null }>("select escrow_solana_address from escrows where id = $1", [escrow.id]);
  const transfers = [
    { destination: seller.solanaAddress, lamports: amounts.sellerLamports },
    { destination: feeAddress, lamports: amounts.feeLamports },
    { destination: devAddress, lamports: amounts.devLamports },
    { destination: buyer.solanaAddress, lamports: amounts.refundLamports },
  ];
  const signature = await sweepEscrowSplit(transfers, escrow.order_id, deposit[0]?.escrow_solana_address);
  await sql(
    "update escrows set payout_tx = $2, refund_tx = case when $3::bigint > 0 then $2 else refund_tx end, payout_error = null, updated_at = now() where id = $1",
    [escrow.id, signature, amounts.refundLamports.toString()],
  );
  if (amounts.feeLamports > 0n) {
    await recordFeeSettlement({
      orderId: escrow.order_id,
      escrowId: escrow.id,
      amountSats: Number(escrow.fee_sats),
      rail: "solana",
      destination: feeAddress,
      proof: signature,
      solAmount: formatChainAmount(amounts.feeLamports.toString(), 9),
      status: "auto_settled",
      kind: "platform_fee",
    });
  }
  if (amounts.devLamports > 0n) {
    await recordFeeSettlement({
      orderId: escrow.order_id,
      escrowId: escrow.id,
      amountSats: Number(escrow.dev_sats ?? 0),
      rail: "solana",
      destination: devAddress,
      proof: signature,
      solAmount: formatChainAmount(amounts.devLamports.toString(), 9),
      status: "auto_settled",
      kind: "dev_fund",
    });
  }
  await addPayoutEvent(escrow, "solana_custom_split", `${signature} · ${solscanTxUrl(signature)}`);
  return signature;
}
