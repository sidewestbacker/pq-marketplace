import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, Connection, sendAndConfirmTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { sql } from "./db";
import { decryptSecret } from "./wallet-crypto";
import { solanaRpc } from "./chain-balances";

export type EscrowSweepOptions = {
  deductFeeOnRefund?: boolean;
};

async function walletSecrets(userId: string) {
  const rows = await sql<{
    solana_address: string | null;
    solana_key_ciphertext: string | null;
    wallet_frozen: boolean;
  }>(
    "select solana_address, solana_key_ciphertext, wallet_frozen from users where id = $1",
    [userId],
  );
  const row = rows[0];
  if (!row?.solana_key_ciphertext) throw new Error("wallet_missing");
  return row;
}

export async function sweepSolana(userId: string, destination: string, amountSol: string): Promise<string> {
  try {
    new PublicKey(destination);
  } catch {
    throw new Error("invalid_destination");
  }
  const row = await walletSecrets(userId);
  const secret = bs58.decode(await decryptSecret(row.solana_key_ciphertext!));
  const from = await Keypair.fromSecretKey(secret);
  const connection = new Connection(solanaRpc(), "confirmed");
  const lamports = Math.round(Number(amountSol) * 1e9);
  if (!Number.isFinite(lamports) || lamports <= 0) throw new Error("invalid_amount");
  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: from.publicKey,
      toPubkey: new PublicKey(destination),
      lamports,
    }),
  );
  return sendAndConfirmTransaction(connection, tx, [from]);
}

async function signEscrowTransfers(
  from: Keypair,
  transfers: Array<{ destination: string; lamports: bigint }>,
  memo: string,
  options?: EscrowSweepOptions,
): Promise<string> {
  const connection = new Connection(solanaRpc(), "confirmed");
  const fromAddress = from.publicKey.toBase58();

  // Coalesce duplicate destinations and skip self-transfers (retained cleanly in escrow wallet)
  const merged = new Map<string, bigint>();
  let totalRequested = 0n;
  for (const item of transfers) {
    if (item.lamports <= 0n) continue;
    totalRequested += item.lamports;
    let destination: PublicKey;
    try {
      destination = new PublicKey(item.destination);
    } catch {
      throw new Error("invalid_destination");
    }
    const base58 = destination.toBase58();
    if (base58 === fromAddress) continue;
    merged.set(base58, (merged.get(base58) ?? 0n) + item.lamports);
  }
  if (totalRequested <= 0n) throw new Error("invalid_amount");

  const external = [...merged.entries()].map(([destination, lamports]) => ({ destination, lamports }));
  if (external.length === 0) {
    throw new Error("invalid_destination");
  }

  const balance = BigInt(await connection.getBalance(from.publicKey, "confirmed"));
  const rent = BigInt(await connection.getMinimumBalanceForRentExemption(0));
  const feeReserve = 10_000n;

  let total = external.reduce((sum, item) => sum + item.lamports, 0n);

  // For single-recipient refund (100% minus tx fee), deduct network fee cleanly if balance is tight
  if (options?.deductFeeOnRefund && external.length === 1) {
    const maxExactDrain = balance > feeReserve ? balance - feeReserve : 0n;
    const maxWithRent = balance > rent + feeReserve ? balance - rent - feeReserve : 0n;
    if (total > maxWithRent && total <= balance) {
      const adjusted = maxWithRent > 0n ? maxWithRent : maxExactDrain;
      if (adjusted > 0n && adjusted < total) {
        external[0] = { ...external[0], lamports: adjusted };
        total = adjusted;
      }
    }
  }

  const remaining = balance - total - feeReserve;
  if (balance < total + feeReserve || (remaining > 0n && remaining < rent)) {
    throw new Error("insufficient_sol");
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const tx = new Transaction();
      for (const item of external) {
        if (item.lamports > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("invalid_amount");
        tx.add(SystemProgram.transfer({
          fromPubkey: from.publicKey,
          toPubkey: new PublicKey(item.destination),
          lamports: Number(item.lamports),
        }));
      }
      if (memo) {
        tx.add(new TransactionInstruction({
          keys: [],
          programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
          data: new TextEncoder().encode(memo),
        }));
      }
      return await sendAndConfirmTransaction(connection, tx, [from]);
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("payout_failed");
}

export async function sweepEscrowSplit(
  transfers: Array<{ destination: string; lamports: bigint }>,
  memo: string,
  depositAddress?: string | null,
  options?: EscrowSweepOptions,
): Promise<string> {
  const { liveEscrowKeypair, liveEscrowPublicKey } = await import("./solana-escrow");
  const liveAddress = await liveEscrowPublicKey();
  if (liveAddress && (!depositAddress || depositAddress === liveAddress)) {
    const keypair = await liveEscrowKeypair();
    if (!keypair) throw new Error("awaiting_key");
    return signEscrowTransfers(keypair, transfers, memo, options);
  }
  return sweepSplit("escrow_platform", transfers, memo, options);
}

export async function sweepSplit(
  userId: string,
  transfers: Array<{ destination: string; lamports: bigint }>,
  memo: string,
  options?: EscrowSweepOptions,
): Promise<string> {
  const { ensureCustomerWallets } = await import("./wallets");
  await ensureCustomerWallets(userId);
  const row = await walletSecrets(userId);
  if (row.wallet_frozen) throw new Error("wallet_frozen");
  const secret = bs58.decode(await decryptSecret(row.solana_key_ciphertext!));
  const from = await Keypair.fromSecretKey(secret);
  return signEscrowTransfers(from, transfers, memo, options);
}
