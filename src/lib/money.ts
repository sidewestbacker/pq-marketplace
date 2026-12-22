export type SpotRates = {
  eurPerBtc: number;
  usdPerBtc: number;
  plnPerBtc: number;
  source: "live" | "reference";
};

export type FiatQuote = {
  eur: number;
  usd: number;
  pln: number;
  source: SpotRates["source"];
};

export function fiatFromSats(sats: number, rates: SpotRates): FiatQuote {
  const btc = sats / 100_000_000;
  return {
    eur: Math.round(btc * rates.eurPerBtc * 100) / 100,
    usd: Math.round(btc * rates.usdPerBtc * 100) / 100,
    pln: Math.round(btc * rates.plnPerBtc * 100) / 100,
    source: rates.source,
  };
}

export function satsFromFiat(amount: number, perBtc: number): number {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(perBtc) || perBtc <= 0) return 0;
  return Math.max(1, Math.round((amount / perBtc) * 100_000_000));
}

export function formatFiat(fiat: Pick<FiatQuote, "eur" | "usd" | "pln">): string {
  return `${fiat.eur.toFixed(2)} EUR · ${fiat.usd.toFixed(2)} USD · ${fiat.pln.toFixed(2)} PLN`;
}
