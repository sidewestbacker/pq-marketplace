const LIGHTNING_ADDRESS = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,24}$/i;
const HTTPS_URL = /^https:\/\/[^\s]+$/i;

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function isLightningAddress(value: string): boolean {
  return LIGHTNING_ADDRESS.test(value);
}

export function isHttpsUrl(value: string): boolean {
  if (!HTTPS_URL.test(value) || value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function normalizeTelegramUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return "";
  if (!/^https:\/\/t\.me\/[A-Za-z0-9_+\-/]+(?:\?[A-Za-z0-9_=&%+./-]*)?$/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname !== "t.me" || url.username || url.password || url.port) return null;
    if (!url.pathname || url.pathname === "/") return null;
    const normalized = `https://t.me${url.pathname}${url.search}`;
    return normalized.length <= 200 ? normalized : null;
  } catch {
    return null;
  }
}

export function isPhotoRef(value: string): boolean {
  if (value.startsWith("/listings/") && /^\/listings\/[a-z0-9._-]+\.svg$/i.test(value)) return true;
  if (value.startsWith("data:image/jpeg;base64,") || value.startsWith("data:image/png;base64,") || value.startsWith("data:image/webp;base64,")) {
    return value.length <= 450_000;
  }
  return isHttpsUrl(value);
}

export function isCashuToken(value: string): boolean {
  return /^cashu[AB][A-Za-z0-9_-]{20,8000}$/.test(value.trim());
}

export function isCashuRequest(value: string): boolean {
  return /^creqA[A-Za-z0-9_-]{8,4000}$/.test(value.trim());
}

export function normalizeBeyAddress(value: string): string | null {
  const raw = value.trim().replace(/^lightning:/i, "");
  if (!raw) return "";
  if (/^npub1[023456789acdefghjklmnpqrstuvwxyz]{20,120}$/i.test(raw)) return raw.toLowerCase();
  const address = raw.toLowerCase();
  return isLightningAddress(address) ? address : null;
}

export function normalizeLightningPay(value: string): string | null {
  const raw = value.trim().replace(/^lightning:/i, "").toLowerCase();
  if (!raw) return "";
  return isLightningAddress(raw) ? raw : null;
}

export function mintForLightningPay(value: string): string {
  return value.trim().toLowerCase().endsWith("@npub.cash") ? "https://21mint.me" : "";
}

export function normalizeMintUrl(value: string): string | null {
  let raw = value.trim().replace(/\/+$/, "");
  if (!raw) return "";
  if (!/^https?:\/\//i.test(raw) && /^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(raw)) raw = `https://${raw}`;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) return null;
    const normalized = url.toString().replace(/\/+$/, "");
    return normalized.length <= 300 ? normalized : null;
  } catch {
    return null;
  }
}

export function normalizeCashuAddress(value: string): string | null {
  const raw = value.trim();
  if (!raw) return "";
  if (raw.length > 4000 || /[\u0000-\u001f]/.test(raw) || /^(javascript|data|vbscript):/i.test(raw)) return null;
  if (/^cashu[AB][A-Za-z0-9_-]{20,}$/.test(raw)) return null;
  if (/^creqA[A-Za-z0-9_-]{8,4000}$/.test(raw)) return raw;
  if (/^npub1[023456789acdefghjklmnpqrstuvwxyz]{20,120}$/i.test(raw)) return raw;
  if (/^(02|03)[0-9a-fA-F]{64}$/.test(raw)) return raw;
  if (/^cashu:[^\s]{2,240}$/i.test(raw)) return raw;
  if (/^@[A-Za-z0-9._-]{2,64}$/.test(raw)) return raw;
  if (/^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,24}$/i.test(raw)) return raw.toLowerCase();
  if (/^[A-Za-z0-9][A-Za-z0-9._:@/+~-]{1,180}$/.test(raw)) return raw;
  return null;
}

export function safeTelegramUsername(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_]{5,32}$/.test(value) ? value : null;
}

export function normalizeXmrAddress(value: string): string | null {
  const raw = value.trim().replace(/^monero:/i, "").split("?")[0]?.trim() ?? "";
  if (!raw) return "";
  if (/^[48][1-9A-HJ-NP-Za-km-z]{94}$/.test(raw)) return raw;
  if (/^4[1-9A-HJ-NP-Za-km-z]{105}$/.test(raw)) return raw;
  return null;
}

export function normalizeBtcAddress(value: string): string | null {
  const raw = value.trim().replace(/^bitcoin:/i, "").split("?")[0]?.trim() ?? "";
  if (!raw) return "";
  if (/^(bc1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{25,87})$/i.test(raw)) return raw.toLowerCase();
  if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(raw)) return raw;
  return null;
}
