export const DEFAULT_CHAT_ID = "";
export const BOT_USERNAME =
  process.env.TELEGRAM_BOT_USERNAME?.trim() ||
  process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim() ||
  "YourMarketBot";
export const GROUP_USERNAME =
  process.env.TELEGRAM_GROUP_USERNAME?.trim() ||
  process.env.NEXT_PUBLIC_TELEGRAM_GROUP_USERNAME?.trim() ||
  "your_marketplace";
export const OWNER_TELEGRAM_ID =
  (process.env.TELEGRAM_ADMIN_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)[0] ?? "";
export const OWNER_USERNAME =
  process.env.ADMIN_USERNAME?.trim().replace(/^@/, "") || "admin";

export function botToken(): string {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
}

export function chatId(): string {
  return (
    process.env.TELEGRAM_GROUP_CHAT_ID?.trim() ||
    process.env.TELEGRAM_CHAT_ID?.trim() ||
    DEFAULT_CHAT_ID
  );
}

export function webhookSecret(): string {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "";
}

export function adminIds(): string[] {
  const fromEnv = (process.env.TELEGRAM_ADMIN_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return [...new Set(fromEnv)];
}

export function adminAccessToken(): string {
  return process.env.ADMIN_ACCESS_TOKEN?.trim() ?? "";
}

export function isVerifiedAdminIdentity(telegramId: string | null | undefined): boolean {
  return Boolean(telegramId && adminIds().includes(telegramId));
}
