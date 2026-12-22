import { fiatFromSats, type FiatQuote, type SpotRates } from "./money";

type Rates = Required<
  Pick<
    SpotRates,
    | "eurPerBtc"
    | "usdPerBtc"
    | "plnPerBtc"
    | "eurPerXmr"
    | "usdPerXmr"
    | "plnPerXmr"
    | "eurPerSol"
    | "usdPerSol"
    | "plnPerSol"
    | "eurPerEth"
    | "usdPerEth"
    | "plnPerEth"
    | "source"
  >
> & { fetchedAt: number; updatedAt: string };

const cache = globalThis as unknown as { pqRates?: Rates };

const REFERENCE: Rates = {
  eurPerBtc: 82_000,
  usdPerBtc: 89_000,
  plnPerBtc: 350_000,
  eurPerXmr: 185,
  usdPerXmr: 200,
  plnPerXmr: 790,
  eurPerSol: 165,
  usdPerSol: 180,
  plnPerSol: 705,
  eurPerEth: 2_900,
  usdPerEth: 3_150,
  plnPerEth: 12_400,
  source: "reference",
  fetchedAt: 0,
  updatedAt: new Date(0).toISOString(),
};

const CACHE_MS = 5 * 60_000;

function validPos(n: unknown): number | null {
  const num = Number(n);
  return Number.isFinite(num) && num > 0 ? num : null;
}

async function readCoinGecko(): Promise<Partial<Rates>> {
  const response = await fetch(
    "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,monero,solana,ethereum&vs_currencies=eur,usd,pln",
    {
      signal: AbortSignal.timeout(4000),
      headers: { accept: "application/json" },
    },
  );
  if (!response.ok) throw new Error("coingecko http");
  const body = (await response.json()) as Record<string, { eur?: number; usd?: number; pln?: number } | undefined>;
  const btc = body.bitcoin;
  const xmr = body.monero;
  const sol = body.solana;
  const eth = body.ethereum;
  const eurPerBtc = validPos(btc?.eur);
  const usdPerBtc = validPos(btc?.usd);
  const plnPerBtc = validPos(btc?.pln);
  if (!eurPerBtc || !usdPerBtc || !plnPerBtc) throw new Error("coingecko btc");
  const plnPerEur = plnPerBtc / eurPerBtc;
  return {
    eurPerBtc,
    usdPerBtc,
    plnPerBtc,
    eurPerXmr: validPos(xmr?.eur) ?? undefined,
    usdPerXmr: validPos(xmr?.usd) ?? undefined,
    plnPerXmr: validPos(xmr?.pln) ?? (validPos(xmr?.eur) ? Math.round(validPos(xmr?.eur)! * plnPerEur * 100) / 100 : undefined),
    eurPerSol: validPos(sol?.eur) ?? undefined,
    usdPerSol: validPos(sol?.usd) ?? undefined,
    plnPerSol: validPos(sol?.pln) ?? (validPos(sol?.eur) ? Math.round(validPos(sol?.eur)! * plnPerEur * 100) / 100 : undefined),
    eurPerEth: validPos(eth?.eur) ?? undefined,
    usdPerEth: validPos(eth?.usd) ?? undefined,
    plnPerEth: validPos(eth?.pln) ?? (validPos(eth?.eur) ? Math.round(validPos(eth?.eur)! * plnPerEur * 100) / 100 : undefined),
  };
}

async function readKraken(): Promise<Partial<Rates>> {
  const response = await fetch(
    "https://api.kraken.com/0/public/Ticker?pair=XBTEUR,XBTUSD,XMREUR,XMRUSD,SOLEUR,SOLUSD,ETHEUR,ETHUSD",
    {
      signal: AbortSignal.timeout(4000),
      headers: { accept: "application/json" },
    },
  );
  if (!response.ok) throw new Error("kraken http");
  const body = (await response.json()) as { result?: Record<string, { c?: [string, string] }> };
  const result = body.result ?? {};
  const price = (...keys: string[]) => {
    for (const key of keys) {
      const val = validPos(result[key]?.c?.[0]);
      if (val) return val;
    }
    return null;
  };
  const eurPerBtc = price("XXBTZEUR", "XBTEUR");
  const usdPerBtc = price("XXBTZUSD", "XBTUSD");
  const eurPerXmr = price("XXMRZEUR", "XMREUR");
  const usdPerXmr = price("XXMRZUSD", "XMRUSD");
  const eurPerSol = price("SOLEUR");
  const usdPerSol = price("SOLUSD");
  const eurPerEth = price("XETHZEUR", "ETHEUR");
  const usdPerEth = price("XETHZUSD", "ETHUSD");
  return {
    eurPerBtc: eurPerBtc ?? undefined,
    usdPerBtc: usdPerBtc ?? undefined,
    eurPerXmr: eurPerXmr ?? undefined,
    usdPerXmr: usdPerXmr ?? undefined,
    eurPerSol: eurPerSol ?? undefined,
    usdPerSol: usdPerSol ?? undefined,
    eurPerEth: eurPerEth ?? undefined,
    usdPerEth: usdPerEth ?? undefined,
  };
}

async function readCoinbase(pair: string): Promise<number | null> {
  try {
    const response = await fetch(`https://api.coinbase.com/v2/prices/${pair}/spot`, {
      signal: AbortSignal.timeout(3500),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: { amount?: string } };
    return validPos(body.data?.amount);
  } catch {
    return null;
  }
}

async function readLive(): Promise<Rates> {
  let merged: Partial<Rates> = {};
  try {
    merged = await readCoinGecko();
  } catch {
    merged = {};
  }

  // Fill any missing BTC/XMR/SOL/ETH fields from Kraken + Coinbase
  if (!merged.eurPerBtc || !merged.eurPerXmr || !merged.eurPerSol || !merged.plnPerBtc) {
    const [krakenRes, cbBtcEur, cbBtcUsd, cbBtcPln, cbSolEur] = await Promise.all([
      readKraken().catch(() => ({} as Partial<Rates>)),
      merged.eurPerBtc ? Promise.resolve(merged.eurPerBtc) : readCoinbase("BTC-EUR"),
      merged.usdPerBtc ? Promise.resolve(merged.usdPerBtc) : readCoinbase("BTC-USD"),
      merged.plnPerBtc ? Promise.resolve(merged.plnPerBtc) : readCoinbase("BTC-PLN"),
      merged.eurPerSol ? Promise.resolve(merged.eurPerSol) : readCoinbase("SOL-EUR"),
    ]);

    const eurPerBtc = merged.eurPerBtc ?? krakenRes.eurPerBtc ?? cbBtcEur;
    const usdPerBtc = merged.usdPerBtc ?? krakenRes.usdPerBtc ?? cbBtcUsd;
    const plnPerBtc = merged.plnPerBtc ?? cbBtcPln ?? (eurPerBtc ? Math.round(eurPerBtc * 4.26 * 100) / 100 : null);
    if (!eurPerBtc || !usdPerBtc || !plnPerBtc) throw new Error("rates_unavailable");

    const plnPerEur = plnPerBtc / eurPerBtc;
    const usdPerEur = usdPerBtc / eurPerBtc;

    const eurPerXmr = merged.eurPerXmr ?? krakenRes.eurPerXmr ?? REFERENCE.eurPerXmr;
    const usdPerXmr = merged.usdPerXmr ?? krakenRes.usdPerXmr ?? Math.round(eurPerXmr * usdPerEur * 100) / 100;
    const plnPerXmr = merged.plnPerXmr ?? Math.round(eurPerXmr * plnPerEur * 100) / 100;

    const eurPerSol = merged.eurPerSol ?? krakenRes.eurPerSol ?? cbSolEur ?? REFERENCE.eurPerSol;
    const usdPerSol = merged.usdPerSol ?? krakenRes.usdPerSol ?? Math.round(eurPerSol * usdPerEur * 100) / 100;
    const plnPerSol = merged.plnPerSol ?? Math.round(eurPerSol * plnPerEur * 100) / 100;

    const eurPerEth = merged.eurPerEth ?? krakenRes.eurPerEth ?? REFERENCE.eurPerEth;
    const usdPerEth = merged.usdPerEth ?? krakenRes.usdPerEth ?? Math.round(eurPerEth * usdPerEur * 100) / 100;
    const plnPerEth = merged.plnPerEth ?? Math.round(eurPerEth * plnPerEur * 100) / 100;

    const now = Date.now();
    return {
      eurPerBtc,
      usdPerBtc,
      plnPerBtc,
      eurPerXmr,
      usdPerXmr,
      plnPerXmr,
      eurPerSol,
      usdPerSol,
      plnPerSol,
      eurPerEth,
      usdPerEth,
      plnPerEth,
      source: "live",
      fetchedAt: now,
      updatedAt: new Date(now).toISOString(),
    };
  }

  const now = Date.now();
  return {
    eurPerBtc: merged.eurPerBtc!,
    usdPerBtc: merged.usdPerBtc!,
    plnPerBtc: merged.plnPerBtc!,
    eurPerXmr: merged.eurPerXmr ?? REFERENCE.eurPerXmr,
    usdPerXmr: merged.usdPerXmr ?? REFERENCE.usdPerXmr,
    plnPerXmr: merged.plnPerXmr ?? REFERENCE.plnPerXmr,
    eurPerSol: merged.eurPerSol ?? REFERENCE.eurPerSol,
    usdPerSol: merged.usdPerSol ?? REFERENCE.usdPerSol,
    plnPerSol: merged.plnPerSol ?? REFERENCE.plnPerSol,
    eurPerEth: merged.eurPerEth ?? REFERENCE.eurPerEth,
    usdPerEth: merged.usdPerEth ?? REFERENCE.usdPerEth,
    plnPerEth: merged.plnPerEth ?? REFERENCE.plnPerEth,
    source: "live",
    fetchedAt: now,
    updatedAt: new Date(now).toISOString(),
  };
}

export async function getRates(): Promise<Rates> {
  const current = cache.pqRates;
  if (current && Date.now() - current.fetchedAt < CACHE_MS) return current;
  try {
    const live = await readLive();
    cache.pqRates = live;
    return live;
  } catch {
    if (current?.source === "live") {
      cache.pqRates = { ...current, fetchedAt: Date.now() };
      return cache.pqRates;
    }
    const now = Date.now();
    cache.pqRates = { ...REFERENCE, fetchedAt: now, updatedAt: new Date(now).toISOString() };
    return cache.pqRates;
  }
}

export function fiatForSats(sats: number, rates: SpotRates): FiatQuote {
  return fiatFromSats(sats, rates);
}
