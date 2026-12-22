import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type TelegramProfile = {
  id?: number | string;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
  language_code?: string;
};

function safeEqualHex(left: string, right: string): boolean {
  if (!/^[0-9a-f]+$/i.test(left) || !/^[0-9a-f]+$/i.test(right)) return false;
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

function freshAuthDate(value: string | undefined): boolean {
  const authDate = Number(value ?? "0");
  return Number.isFinite(authDate) && authDate > 0 && Date.now() / 1000 - authDate <= 86_400;
}

export function verifyInitData(initData: string, token: string): Record<string, string> | null {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  params.delete("hash");
  const pairs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dataCheck = pairs.map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const digest = createHmac("sha256", secret).update(dataCheck).digest("hex");
  if (!safeEqualHex(digest, hash)) return null;
  if (!freshAuthDate(params.get("auth_date") ?? undefined)) return null;
  return Object.fromEntries(params.entries());
}

export function verifyTelegramLogin(payload: Record<string, unknown>, token: string): TelegramProfile | null {
  const hash = typeof payload.hash === "string" ? payload.hash : "";
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash) || !token) return null;
  const pairs = Object.entries(payload)
    .filter(([key, value]) => key !== "hash" && value !== undefined && value !== null && value !== "")
    .map(([key, value]) => [key, String(value)] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  const dataCheck = pairs.map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = createHash("sha256").update(token).digest();
  const digest = createHmac("sha256", secret).update(dataCheck).digest("hex");
  if (!safeEqualHex(digest, hash)) return null;
  const authDate = typeof payload.auth_date === "string" || typeof payload.auth_date === "number" ? String(payload.auth_date) : "";
  if (!freshAuthDate(authDate)) return null;
  const id = typeof payload.id === "string" || typeof payload.id === "number" ? String(payload.id) : "";
  if (!/^[0-9]{1,20}$/.test(id)) return null;
  return {
    id,
    username: typeof payload.username === "string" ? payload.username : undefined,
    first_name: typeof payload.first_name === "string" ? payload.first_name : undefined,
    last_name: typeof payload.last_name === "string" ? payload.last_name : undefined,
    photo_url: typeof payload.photo_url === "string" ? payload.photo_url : undefined,
  };
}
