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
