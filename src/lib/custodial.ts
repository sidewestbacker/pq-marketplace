import { Keypair, PublicKey, SystemProgram, Transaction, Connection, sendAndConfirmTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { sql } from "./db";
import { decryptSecret } from "./wallet-crypto";
import { solanaRpc } from "./chain-balances";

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

async function signEscrowTransfers(from: Keypair, transfers: Array<{ destination: string; lamports: bigint }>, memo: string): Promise<string> {
  const connection = new Connection(solanaRpc(), "confirmed");
  const payable = transfers.filter((item) => item.lamports > 0n);
  if (payable.length === 0) throw new Error("invalid_amount");
  let total = 0n;
  const tx = new Transaction();
  for (const item of payable) {
    let destination: PublicKey;
    try {
      destination = new PublicKey(item.destination);
    } catch {
      throw new Error("invalid_destination");
    }
    if (item.lamports > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("invalid_amount");
    total += item.lamports;
    tx.add(SystemProgram.transfer({
      fromPubkey: from.publicKey,
      toPubkey: destination,
      lamports: Number(item.lamports),
    }));
  }
  if (memo) {
    const { TransactionInstruction } = await import("@solana/web3.js");
    tx.add(new TransactionInstruction({
      keys: [],
      programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
      data: new TextEncoder().encode(memo),
    }));
  }
  const balance = BigInt(await connection.getBalance(from.publicKey, "confirmed"));
  const rent = BigInt(await connection.getMinimumBalanceForRentExemption(0));
  const feeReserve = 10_000n;
  if (balance < total + rent + feeReserve) throw new Error("insufficient_sol");
  return sendAndConfirmTransaction(connection, tx, [from]);
}

export async function sweepEscrowSplit(
  transfers: Array<{ destination: string; lamports: bigint }>,
  memo: string,
  depositAddress?: string | null,
): Promise<string> {
  const { liveEscrowKeypair, liveEscrowPublicKey } = await import("./solana-escrow");
  const liveAddress = await liveEscrowPublicKey();
  if (liveAddress && depositAddress === liveAddress) {
    const keypair = await liveEscrowKeypair();
    if (!keypair) throw new Error("awaiting_key");
    return signEscrowTransfers(keypair, transfers, memo);
  }
  return sweepSplit("escrow_platform", transfers, memo);
}

export async function sweepSplit(
  userId: string,
  transfers: Array<{ destination: string; lamports: bigint }>,
  memo: string,
): Promise<string> {
  const { ensureCustomerWallets } = await import("./wallets");
  await ensureCustomerWallets(userId);
  const row = await walletSecrets(userId);
  if (row.wallet_frozen) throw new Error("wallet_frozen");
  const secret = bs58.decode(await decryptSecret(row.solana_key_ciphertext!));
  const from = await Keypair.fromSecretKey(secret);
  return signEscrowTransfers(from, transfers, memo);
}
