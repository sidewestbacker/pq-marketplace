import { adminIds, botToken, chatId, webhookSecret, BOT_USERNAME, GROUP_USERNAME } from "@/lib/config";
import { json } from "@/lib/http";
import { readAdmin } from "@/lib/admin-auth";
import { storedAppUrl, telegramApi } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await readAdmin();
  const tokenReady = botToken() !== "";
  const isAdmin = Boolean(admin);
  if (!isAdmin) {
    return json({
      botConfigured: tokenReady,
      botUsername: BOT_USERNAME,
      groupUsername: GROUP_USERNAME,
      canSetup: false,
      telegramSession: admin?.method === "telegram",
    });
  }
  let webhook: { url?: string; pending?: number; lastError?: string } | null = null;
  if (tokenReady) {
    const info = await telegramApi("getWebhookInfo", {});
    const result = info.result as { url?: string; pending_update_count?: number; last_error_message?: string } | undefined;
    webhook = {
      url: result?.url || "",
      pending: result?.pending_update_count ?? 0,
      lastError: result?.last_error_message || "",
    };
  }
  return json({
    botConfigured: tokenReady,
    webhookSecretConfigured: webhookSecret() !== "",
    chatId: chatId(),
    botUsername: BOT_USERNAME,
    groupUsername: GROUP_USERNAME,
    appUrl: await storedAppUrl(),
    webhook,
    adminIdsConfigured: adminIds().length > 0,
    canSetup: true,
    telegramSession: true,
  });
}
