import { isResponse, json, readBody, requireUser } from "@/lib/http";
import { sql } from "@/lib/db";
import { ensureCustomerWallets, setPreferredNetwork } from "@/lib/wallets";
import { fiatForSats, getRates } from "@/lib/rates";
import { refreshOnchainPqm, solNativeBalance } from "@/lib/chain-balances";
import { allowRateDb } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const wallet = await ensureCustomerWallets(user.id);
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  let solBalance = "";
  let pqmSolana = 0;
  if (refresh) {
    if (!(await allowRateDb(`wallet-refresh:${user.id}`, 8, 60_000))) return json({ error: "rate_limited" }, 429);
    solBalance = await solNativeBalance(wallet.solanaAddress).catch(() => "unavailable");
    pqmSolana = await refreshOnchainPqm(user.id, wallet.solanaAddress).catch(() => 0);
  } else {
    const stored = await sql<{ pqm_solana: string | number }>("select pqm_solana from users where id = $1", [user.id]);
    pqmSolana = Number(stored[0]?.pqm_solana ?? 0);
  }
  const history = await sql<{
    id: string;
    status: string;
    price_sats: number;
    payment_method: string | null;
    created_at: string;
    title_pl: string;
    title_en: string;
    buyer_id: string;
  }>(
    `select o.id, o.status, o.price_sats, o.payment_method, o.created_at, l.title_pl, l.title_en, o.buyer_id
     from orders o join listings l on l.id = o.listing_id
     where o.buyer_id = $1 or o.seller_id = $1
     order by o.created_at desc limit 20`,
    [user.id],
  );
  const rates = await getRates();
  return json({
    wallet: {
      solanaAddress: wallet.solanaAddress,
      preferredNetwork: wallet.preferredNetwork,
      encryption: wallet.encryption,
      solanaQr: `solana:${wallet.solanaAddress}`,
      solBalance,
      pqmSolana,
    },
    history: history.map((row) => ({
      id: row.id,
      status: row.status,
      priceSats: Number(row.price_sats),
      fiat: fiatForSats(Number(row.price_sats), rates),
      paymentMethod: row.payment_method,
      createdAt: row.created_at,
      titlePl: row.title_pl,
      titleEn: row.title_en,
      role: row.buyer_id === user.id ? "buyer" : "seller",
    })),
  });
}

export async function PATCH(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(request).catch(() => null);
  if (body?.preferredNetwork !== "solana") return json({ error: "invalid_network" }, 400);
  await ensureCustomerWallets(user.id);
  await setPreferredNetwork(user.id, "solana");
  return json({ ok: true, preferredNetwork: "solana" });
}
