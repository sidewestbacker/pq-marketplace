import { json } from "@/lib/http";
import { splitPrice } from "@/lib/fees";
import { fiatForSats, getRates } from "@/lib/rates";
import { solSplitForSats } from "@/lib/payment-verify";

export const dynamic = "force-dynamic";

const EXAMPLE_SATS = 10_000;

export async function GET() {
  const split = splitPrice(EXAMPLE_SATS);
  const rates = await getRates();
  const sol = await solSplitForSats(split.priceSats, split.feeSats, split.devSats).catch(() => null);
  return json({
    priceSats: split.priceSats,
    sellerSats: split.sellerSats,
    feeSats: split.feeSats,
    devSats: split.devSats,
    ownerSats: split.ownerSats,
    fiat: fiatForSats(split.priceSats, rates),
    sellerFiat: fiatForSats(split.sellerSats, rates),
    feeFiat: fiatForSats(split.feeSats, rates),
    devFiat: fiatForSats(split.devSats, rates),
    ownerFiat: fiatForSats(split.ownerSats, rates),
    totalSol: sol?.totalSol ?? null,
    sellerSol: sol?.sellerSol ?? null,
    feeSol: sol?.feeSol ?? null,
    devSol: sol?.devSol ?? null,
    ownerSol: sol?.ownerSol ?? null,
  });
}
