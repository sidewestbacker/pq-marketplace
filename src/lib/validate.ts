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
  const compact = raw.replace(/\s+/g, "");
  if (compact === "@" || /^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\/?$/i.test(compact)) return "";
  let candidate = raw;
  if (candidate.startsWith("@")) candidate = `https://t.me/${candidate.slice(1).replace(/^\/+/, "")}`;
  else if (/^[A-Za-z0-9_]{2,32}$/.test(candidate)) candidate = `https://t.me/${candidate}`;
  else if (/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)(\/|$)/i.test(candidate)) {
    candidate = candidate.replace(/^http:\/\//i, "https://");
    if (!/^https:\/\//i.test(candidate)) candidate = `https://${candidate}`;
  } else {
    return null;
  }
  try {
    const url = new URL(candidate);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (host !== "t.me" && host !== "telegram.me") return null;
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

export function safeTelegramUsername(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_]{5,32}$/.test(value) ? value : null;
}
