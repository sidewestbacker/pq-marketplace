export const DEFAULT_PLATFORM_FEE_ADDRESS = "admin@bey.cash";
export const DEFAULT_PLATFORM_FEE_PERCENT = 10;
export const DEFAULT_DEV_FUND_PERCENT = 2;

export function platformFeeAddress(): string {
  const value = process.env.PLATFORM_FEE_ADDRESS?.trim().toLowerCase() ?? "";
  return value || DEFAULT_PLATFORM_FEE_ADDRESS;
}

export function platformFeePercent(): number {
  const raw = Number(process.env.PLATFORM_FEE_PERCENT ?? DEFAULT_PLATFORM_FEE_PERCENT);
  if (!Number.isFinite(raw) || raw < 0 || raw > 50) return DEFAULT_PLATFORM_FEE_PERCENT;
  return Math.round(raw);
}

export function devFundPercent(): number {
  const raw = Number(process.env.PLATFORM_DEV_PERCENT ?? DEFAULT_DEV_FUND_PERCENT);
  if (!Number.isFinite(raw) || raw < 0 || raw > 20) return DEFAULT_DEV_FUND_PERCENT;
  return Math.round(raw);
}

export type PriceSplit = {
  priceSats: number;
  sellerSats: number;
  feeSats: number;
  devSats: number;
  ownerSats: number;
  feePercent: number;
  devPercent: number;
  feeAddress: string;
};

export function splitPrice(priceSats: number, _feePercent = platformFeePercent()): PriceSplit {
  const price = Math.max(0, Math.round(priceSats));
  const feePercent = platformFeePercent();
  const devPercent = devFundPercent();
  let feeSats = Math.round((price * feePercent) / 100);
  let devSats = Math.round((price * devPercent) / 100);
  if (feeSats + devSats > price) {
    devSats = Math.min(devSats, price);
    feeSats = Math.max(0, price - devSats);
  }
  const sellerSats = price - feeSats - devSats;
  return {
    priceSats: price,
    sellerSats,
    feeSats,
    devSats,
    ownerSats: feeSats + devSats,
    feePercent,
    devPercent,
    feeAddress: platformFeeAddress(),
  };
}

export function splitFromStored(priceSats: number, sellerSats: number, feeSats: number, devSats: number): PriceSplit {
  const price = Math.max(0, Math.round(priceSats));
  const fee = Math.max(0, Math.round(feeSats));
  const dev = Math.max(0, Math.round(devSats));
  const seller = Math.max(0, Math.round(sellerSats));
  if (seller + fee + dev === price) {
    return {
      priceSats: price,
      sellerSats: seller,
      feeSats: fee,
      devSats: dev,
      ownerSats: fee + dev,
      feePercent: platformFeePercent(),
      devPercent: dev > 0 ? devFundPercent() : 0,
      feeAddress: platformFeeAddress(),
    };
  }
  return splitPrice(price);
}
