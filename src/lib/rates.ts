import { fiatFromSats, type FiatQuote, type SpotRates } from "./money";

type Rates = SpotRates & { fetchedAt: number };

const cache = globalThis as unknown as { pqRates?: Rates };

const REFERENCE: Rates = {
  eurPerBtc: 42_300,
  usdPerBtc: 45_300,
  plnPerBtc: 187_500,
  source: "reference",
  fetchedAt: 0,
};

const CACHE_MS = 8 * 60_000;

async function readCoinbase(currency: "EUR" | "USD" | "PLN"): Promise<number> {
  const response = await fetch(`https://api.coinbase.com/v2/prices/BTC-${currency}/spot`, {
    signal: AbortSignal.timeout(4000),
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error("rate http");
  const body = (await response.json()) as { data?: { amount?: string } };
  const amount = Number(body.data?.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("rate value");
  return amount;
}

async function readCoinGecko(): Promise<Pick<SpotRates, "eurPerBtc" | "usdPerBtc" | "plnPerBtc">> {
  const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=eur,usd,pln", {
    signal: AbortSignal.timeout(4000),
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error("rate http");
  const body = (await response.json()) as { bitcoin?: { eur?: number; usd?: number; pln?: number } };
  const eurPerBtc = Number(body.bitcoin?.eur);
  const usdPerBtc = Number(body.bitcoin?.usd);
  const plnPerBtc = Number(body.bitcoin?.pln);
  if (![eurPerBtc, usdPerBtc, plnPerBtc].every((amount) => Number.isFinite(amount) && amount > 0)) {
    throw new Error("rate value");
  }
  return { eurPerBtc, usdPerBtc, plnPerBtc };
}

async function readLive(): Promise<Pick<SpotRates, "eurPerBtc" | "usdPerBtc" | "plnPerBtc">> {
  try {
    const [eurPerBtc, usdPerBtc, plnPerBtc] = await Promise.all([
      readCoinbase("EUR"),
      readCoinbase("USD"),
      readCoinbase("PLN"),
    ]);
    return { eurPerBtc, usdPerBtc, plnPerBtc };
  } catch {
    return readCoinGecko();
  }
}

export async function getRates(): Promise<Rates> {
  const current = cache.pqRates;
  if (current && Date.now() - current.fetchedAt < CACHE_MS) return current;
  try {
    const live = await readLive();
    cache.pqRates = { ...live, source: "live", fetchedAt: Date.now() };
    return cache.pqRates;
  } catch {
    if (current?.source === "live") {
      cache.pqRates = { ...current, fetchedAt: Date.now() };
      return cache.pqRates;
    }
    cache.pqRates = { ...REFERENCE, fetchedAt: Date.now() };
    return cache.pqRates;
  }
}

export function fiatForSats(sats: number, rates: SpotRates): FiatQuote {
  return fiatFromSats(sats, rates);
}
