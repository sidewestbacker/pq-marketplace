import { PublicKey } from "@solana/web3.js";
import { json } from "@/lib/http";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { solNativeBalance } from "@/lib/chain-balances";
import { getRates } from "@/lib/rates";
import { fiatFromSol } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const address = (new URL(request.url).searchParams.get("address") ?? "").trim();
  if (!address) return json({ error: "missing_address" }, 400);
  try {
    new PublicKey(address);
  } catch {
    return json({ error: "invalid_solana_address" }, 400);
  }
  if (!(await allowRateDb(`sol-balance:${clientKey(request)}`, 30, 60_000))) {
    return json({ error: "rate_limited" }, 429);
  }
  const [solRaw, rates] = await Promise.all([
    solNativeBalance(address).catch(() => "0.000000"),
    getRates(),
  ]);
  const solNum = Number(solRaw);
  const sol = Number.isFinite(solNum) ? solNum.toFixed(6) : "0.000000";
  return json({
    address,
    sol,
    fiat: fiatFromSol(Number.isFinite(solNum) ? solNum : 0, rates),
    solscan: `https://solscan.io/account/${address}`,
  });
}
