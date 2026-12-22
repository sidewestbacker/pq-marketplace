import { Connection, PublicKey } from "@solana/web3.js";

export function solanaRpc(): string {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export async function solanaRpcCall(method: string, params: unknown[], timeoutMs = 8000): Promise<unknown> {
  const url = solanaRpc();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "post-quantum-marketplace" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        if ((response.status === 429 || response.status >= 500) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        throw new Error(`rpc_http_${response.status}`);
      }
      const body = (await response.json()) as { result?: unknown; error?: { message?: string } };
      if (body.error) throw new Error(body.error.message || "rpc_error");
      return body.result;
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("rpc_error");
}

export async function solNativeBalance(address: string): Promise<string> {
  new PublicKey(address);
  try {
    const result = (await solanaRpcCall("getBalance", [address, { commitment: "confirmed" }])) as { value?: number } | number;
    const lamports = typeof result === "number" ? result : Number(result?.value ?? NaN);
    if (Number.isFinite(lamports) && lamports >= 0) {
      return (lamports / 1e9).toFixed(6);
    }
  } catch {
    // fallback to web3.js Connection
  }
  const connection = new Connection(solanaRpc(), "confirmed");
  const lamports = await connection.getBalance(new PublicKey(address), "confirmed");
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
