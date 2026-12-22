import { botToken, chatId, webhookSecret } from "@/lib/config";
import { isAdminResponse, json, readBody, requirePermission, safeAppUrl } from "@/lib/http";
import { rememberAppUrl, telegramApi } from "@/lib/telegram";
import { cleanMultiline } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await requirePermission("super");
  if (isAdminResponse(admin)) return admin;
  if (!botToken()) return json({ error: "bot_token_missing" }, 409);

  const body = await readBody(request).catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "";
  const appUrl = safeAppUrl(body?.appUrl);
  if (!appUrl || !appUrl.startsWith("https://")) return json({ error: "invalid_app_url" }, 400);
  await rememberAppUrl(appUrl);

  if (action === "webhook") {
    const secret = webhookSecret();
    if (!secret) return json({ error: "webhook_secret_missing" }, 409);
    const result = await telegramApi("setWebhook", {
      url: `${appUrl}/api/telegram/webhook`,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false,
    });
    if (!result.ok) return json({ error: "telegram_error", detail: result.description ?? "setWebhook failed" }, 502);
    return json({ ok: true, webhookUrl: `${appUrl}/api/telegram/webhook` });
  }

  if (action === "menu") {
    const result = await telegramApi("setChatMenuButton", {
      menu_button: { type: "web_app", text: "Marketplace", web_app: { url: appUrl } },
    });
    if (!result.ok) return json({ error: "telegram_error", detail: result.description ?? "setChatMenuButton failed" }, 502);
    return json({ ok: true });
  }

  if (action === "pin-launcher") {
    const sent = await telegramApi("sendMessage", {
      chat_id: chatId(),
      text: [
        "POST QUANTUM MARKETPLACE",
        "",
        "Marketplace grupy @your_marketplace_group — wersja Web.",
        "Produkty fizyczne w miastach i regionach.",
        "Płatności: Bey Wallet QR i Solana.",
        "",
        appUrl,
      ].join("\n"),
      reply_markup: {
        inline_keyboard: [[{ text: "Otwórz Marketplace", url: appUrl }]],
      },
      disable_web_page_preview: true,
    });
    if (!sent.ok) return json({ error: "telegram_error", detail: sent.description ?? "sendMessage failed" }, 502);
    const messageId = (sent.result as { message_id?: number } | undefined)?.message_id;
    let pinned = false;
    let pinError = "";
    if (messageId) {
      const pin = await telegramApi("pinChatMessage", {
        chat_id: chatId(),
        message_id: messageId,
        disable_notification: false,
      });
      pinned = pin.ok;
      pinError = pin.ok ? "" : pin.description ?? "pin failed";
    }
    return json({ ok: true, pinned, pinError });
  }

  if (action === "test-post" || action === "announce") {
    const text = action === "announce"
      ? cleanMultiline(body?.text, 1200)
      : "POST QUANTUM MARKETPLACE\n\nTest publikacji. Przycisk otwiera Marketplace.";
    if (text.length < 4) return json({ error: "invalid_announcement" }, 400);
    const sent = await telegramApi("sendMessage", {
      chat_id: chatId(),
      text,
      reply_markup: { inline_keyboard: [[{ text: "Otwórz Marketplace", url: appUrl }]] },
      disable_web_page_preview: true,
    });
    if (!sent.ok) return json({ error: "telegram_error", detail: sent.description ?? `send failed ${chatId()}` }, 502);
    return json({ ok: true });
  }

  return json({ error: "unknown_action" }, 400);
}
