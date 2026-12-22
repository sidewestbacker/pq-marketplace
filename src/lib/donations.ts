export const ADMIN_ECASH = "admin@bey.cash";
export const ADMIN_NPUB = "YOUR_NOSTR_NPUB";
export const ADMIN_LIGHTNING = `${ADMIN_NPUB}@npub.cash`;
export const ADMIN_RECEIVING_MINT = "21mint.me";
export const ADMIN_FEE_DESTINATION = `${ADMIN_ECASH} · ${ADMIN_LIGHTNING}`;

export function reservedPaymentDestination(value: string | null | undefined): boolean {
  const normalized = (value ?? "").trim().toLowerCase();
  return normalized === ADMIN_ECASH || normalized === ADMIN_NPUB || normalized === ADMIN_LIGHTNING || normalized === "pay@bey.cash";
}
