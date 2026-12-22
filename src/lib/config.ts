export const DEFAULT_CHAT_ID = "-1000000000000";
export const BOT_USERNAME = "YourMarketBot";
export const GROUP_USERNAME = "your_marketplace_group";
export const OWNER_TELEGRAM_ID = "1000000001";
export const OWNER_USERNAME = "admin";

export function botToken(): string {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
}

export function chatId(): string {
  return process.env.TELEGRAM_CHAT_ID?.trim() || DEFAULT_CHAT_ID;
}

export function webhookSecret(): string {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "";
}

export function adminIds(): string[] {
  const fromEnv = (process.env.TELEGRAM_ADMIN_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return [...new Set([OWNER_TELEGRAM_ID, ...fromEnv])];
}

export function adminAccessToken(): string {
  return process.env.ADMIN_ACCESS_TOKEN?.trim() ?? "";
}

export function isVerifiedAdminIdentity(telegramId: string | null | undefined): boolean {
  return Boolean(telegramId && adminIds().includes(telegramId));
}
