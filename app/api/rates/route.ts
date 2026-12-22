import { json } from "@/lib/http";
import { getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

export async function GET() {
  const rates = await getRates();
  return json({
    eurPerBtc: rates.eurPerBtc,
    usdPerBtc: rates.usdPerBtc,
    plnPerBtc: rates.plnPerBtc,
    source: rates.source,
  });
}
