import { Connection, PublicKey } from "@solana/web3.js";

export function solanaRpc(): string {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export async function solNativeBalance(address: string): Promise<string> {
  const connection = new Connection(solanaRpc(), "confirmed");
  const lamports = await connection.getBalance(new PublicKey(address));
  return (Number(lamports) / 1e9).toFixed(6);
}

export async function splBalance(mint: string, owner: string): Promise<number> {
  const connection = new Connection(solanaRpc(), "confirmed");
  const accounts = await connection.getParsedTokenAccountsByOwner(new PublicKey(owner), { mint: new PublicKey(mint) });
  return accounts.value.reduce((sum, account) => {
    const amount = account.account.data.parsed?.info?.tokenAmount?.uiAmount;
    return sum + (typeof amount === "number" ? amount : 0);
  }, 0);
}

export async function refreshOnchainPqm(userId: string, solanaAddress: string | null): Promise<number> {
  const { configuredSolanaMint } = await import("./pqm");
  const { sql } = await import("./db");
  const spl = await configuredSolanaMint();
  const current = await sql<{ pqm_solana: string | number }>(
    "select pqm_solana from users where id = $1",
    [userId],
  );
  let solana = Number(current[0]?.pqm_solana ?? 0);
  if (!spl) solana = 0;
  else if (solanaAddress) {
    try {
      solana = Math.max(0, Math.floor(await splBalance(spl, solanaAddress)));
    } catch {
      solana = Number(current[0]?.pqm_solana ?? 0);
    }
  }
  await sql(
    "update users set pqm_solana = $2, pqm_onchain = $3 where id = $1",
    [userId, solana, solana],
  );
  return solana;
}
