export type SpotRates = {
  eurPerBtc: number;
  usdPerBtc: number;
  plnPerBtc: number;
  eurPerXmr?: number;
  usdPerXmr?: number;
  plnPerXmr?: number;
  eurPerSol?: number;
  usdPerSol?: number;
  plnPerSol?: number;
  eurPerEth?: number;
  usdPerEth?: number;
  plnPerEth?: number;
  source: "live" | "reference";
  updatedAt?: string;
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

export function fiatFromSol(sol: number, rates: SpotRates): FiatQuote {
  const eurPerSol = rates.eurPerSol ?? 175;
  const usdPerSol = rates.usdPerSol ?? 190;
  const plnPerSol = rates.plnPerSol ?? 745;
  return {
    eur: Math.round(sol * eurPerSol * 100) / 100,
    usd: Math.round(sol * usdPerSol * 100) / 100,
    pln: Math.round(sol * plnPerSol * 100) / 100,
    source: rates.source,
  };
}

export function btcFromSats(sats: number): string {
  if (!Number.isFinite(sats) || sats <= 0) return "0.00000000";
  return (sats / 100_000_000).toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
}

export function xmrFromSats(sats: number, rates: SpotRates): string {
  if (!Number.isFinite(sats) || sats <= 0) return "0.000000";
  const eur = (sats / 100_000_000) * rates.eurPerBtc;
  const eurPerXmr = rates.eurPerXmr && rates.eurPerXmr > 0 ? rates.eurPerXmr : 185;
  const xmr = eur / eurPerXmr;
  return Math.max(0.000001, xmr).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

export function cakeMoneroUri(address: string, amountXmr?: string, description?: string): string {
  const clean = address.trim().replace(/^monero:/i, "");
  const params = new URLSearchParams();
  if (amountXmr && Number(amountXmr) > 0) params.set("tx_amount", amountXmr);
  if (description?.trim()) params.set("tx_description", description.trim().slice(0, 80));
  const query = params.toString();
  return query ? `monero:${clean}?${query}` : `monero:${clean}`;
}

export function cakeBitcoinUri(address: string, amountBtc?: string, label?: string): string {
  const clean = address.trim().replace(/^bitcoin:/i, "");
  const params = new URLSearchParams();
  if (amountBtc && Number(amountBtc) > 0) params.set("amount", amountBtc);
  if (label?.trim()) params.set("label", label.trim().slice(0, 80));
  const query = params.toString();
  return query ? `bitcoin:${clean}?${query}` : `bitcoin:${clean}`;
}

export function satsFromFiat(amount: number, perBtc: number): number {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(perBtc) || perBtc <= 0) return 0;
  return Math.max(1, Math.round((amount / perBtc) * 100_000_000));
}

export function formatFiat(fiat: Pick<FiatQuote, "eur" | "usd" | "pln">): string {
  return `${fiat.eur.toFixed(2)} EUR · ${fiat.usd.toFixed(2)} USD · ${fiat.pln.toFixed(2)} PLN`;
}
