import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { sql } from "./db";
import { encryptSecret, walletEncryptionMode } from "./wallet-crypto";

export type PublicWallet = {
  solanaAddress: string;
  preferredNetwork: "solana";
  encryption: "env" | "local-dev";
};

type WalletRow = {
  solana_address: string | null;
  preferred_network: string | null;
  solana_key_ciphertext: string | null;
};

export async function ensureCustomerWallets(userId: string): Promise<PublicWallet> {
  const rows = await sql<WalletRow>(
    `select solana_address, preferred_network, solana_key_ciphertext
     from users where id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row) throw new Error("user missing");
  if (row.solana_address && row.solana_key_ciphertext) {
    if (row.preferred_network !== "solana") {
      await sql("update users set preferred_network = 'solana' where id = $1", [userId]);
    }
    return publicWallet(row);
  }

  const solana = await Keypair.generate();
  const solanaAddress = solana.publicKey.toBase58();
  const solanaSecret = bs58.encode(solana.secretKey);

  await sql(
    `update users set
      solana_address = coalesce(solana_address, $2),
      solana_key_ciphertext = coalesce(solana_key_ciphertext, $3),
      preferred_network = 'solana'
     where id = $1 and (solana_address is null or solana_key_ciphertext is null)`,
    [userId, solanaAddress, await encryptSecret(solanaSecret)],
  );

  const fresh = await sql<WalletRow>(
    `select solana_address, preferred_network, solana_key_ciphertext
     from users where id = $1`,
    [userId],
  );
  if (!fresh[0]?.solana_address || !fresh[0]?.solana_key_ciphertext) throw new Error("wallet provisioning failed");
  return publicWallet(fresh[0]);
}

function publicWallet(row: WalletRow): PublicWallet {
  return {
    solanaAddress: row.solana_address ?? "",
    preferredNetwork: "solana",
    encryption: walletEncryptionMode(),
  };
}

export async function setPreferredNetwork(userId: string, network: "solana"): Promise<void> {
  await sql("update users set preferred_network = $2 where id = $1", [userId, network]);
}

export async function walletIsFrozen(userId: string): Promise<boolean> {
  const rows = await sql<{ wallet_frozen: boolean }>("select wallet_frozen from users where id = $1", [userId]);
  return Boolean(rows[0]?.wallet_frozen);
}
