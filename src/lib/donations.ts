export const ADMIN_ECASH = "sidewestbacker@bey.cash";
export const ADMIN_NPUB = "npub16jwrnh386vuey59hwv4rl503j5tzvqxgsuyxz5n0vg6jelghheaq2jm57u";
export const ADMIN_LIGHTNING = `${ADMIN_NPUB}@npub.cash`;
export const ADMIN_RECEIVING_MINT = "21mint.me";
export const ADMIN_FEE_DESTINATION = `${ADMIN_ECASH} · ${ADMIN_LIGHTNING}`;

export const SUPPORT_ARBITRUM_USDC = (
  process.env.NEXT_PUBLIC_SUPPORT_ARBITRUM_USDC_ADDRESS
  || process.env.PLATFORM_SUPPORT_ARBITRUM_USDC_ADDRESS
  || ""
).trim();

export const SUPPORT_SOLANA_USDC = (
  process.env.NEXT_PUBLIC_SUPPORT_SOLANA_USDC_ADDRESS
  || process.env.PLATFORM_SUPPORT_SOLANA_USDC_ADDRESS
  || ""
).trim();

export const SUPPORT_MIN_USD = Math.max(
  1,
  Number(process.env.NEXT_PUBLIC_SUPPORT_MIN_USD || "10") || 10,
);

export function reservedPaymentDestination(value: string | null | undefined): boolean {
  const normalized = (value ?? "").trim().toLowerCase();
  return normalized === ADMIN_ECASH || normalized === ADMIN_NPUB || normalized === ADMIN_LIGHTNING || normalized === "pay@bey.cash";
}
