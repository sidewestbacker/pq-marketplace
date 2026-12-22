export const DEFAULT_PLATFORM_FEE_ADDRESS = "admin@bey.cash";
export const DEFAULT_PLATFORM_FEE_PERCENT = 10;

export function platformFeeAddress(): string {
  const value = (
    process.env.PLATFORM_FEE_BEY_ADDRESS ??
    process.env.PLATFORM_FEE_ADDRESS ??
    ""
  )
    .trim()
    .toLowerCase();
  return value || DEFAULT_PLATFORM_FEE_ADDRESS;
}

export function platformFeePercent(): number {
  const raw = Number(process.env.PLATFORM_FEE_PERCENT ?? DEFAULT_PLATFORM_FEE_PERCENT);
  if (!Number.isFinite(raw) || raw < 0 || raw > 50) return DEFAULT_PLATFORM_FEE_PERCENT;
  return Math.round(raw);
}

export function splitPrice(
  priceSats: number,
  feePercent = platformFeePercent()
): {
  priceSats: number;
  sellerSats: number;
  feeSats: number;
  feePercent: number;
  feeAddress: string;
} {
  let feeSats = Math.round((priceSats * feePercent) / 100);
  if (feeSats >= priceSats) feeSats = Math.max(0, priceSats - 1);
  if (feeSats < 1 && priceSats >= 10 && feePercent > 0) feeSats = 1;
  return {
    priceSats,
    sellerSats: priceSats - feeSats,
    feeSats,
    feePercent,
    feeAddress: platformFeeAddress(),
  };
}
