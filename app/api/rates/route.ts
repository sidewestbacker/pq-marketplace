import { json } from "@/lib/http";
import { getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

export async function GET() {
  const rates = await getRates();
  return json({
    eurPerBtc: rates.eurPerBtc,
    usdPerBtc: rates.usdPerBtc,
    plnPerBtc: rates.plnPerBtc,
    eurPerXmr: rates.eurPerXmr,
    usdPerXmr: rates.usdPerXmr,
    plnPerXmr: rates.plnPerXmr,
    eurPerSol: rates.eurPerSol,
    usdPerSol: rates.usdPerSol,
    plnPerSol: rates.plnPerSol,
    eurPerEth: rates.eurPerEth,
    usdPerEth: rates.usdPerEth,
    plnPerEth: rates.plnPerEth,
    btc: { eur: rates.eurPerBtc, usd: rates.usdPerBtc, pln: rates.plnPerBtc },
    xmr: { eur: rates.eurPerXmr, usd: rates.usdPerXmr, pln: rates.plnPerXmr },
    sol: { eur: rates.eurPerSol, usd: rates.usdPerSol, pln: rates.plnPerSol },
    eth: { eur: rates.eurPerEth, usd: rates.usdPerEth, pln: rates.plnPerEth },
    source: rates.source,
    updatedAt: rates.updatedAt,
  });
}
