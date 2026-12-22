import { confirmTelegramLogin } from "@/lib/auth";
import { issueAdminOtp } from "@/lib/admin-auth";
import { botLang, botText, langForTelegramId } from "@/lib/bot-copy";
import { botToken, isVerifiedAdminIdentity } from "@/lib/config";
import { sql } from "@/lib/db";
import { ensureEscrow, markDelivered, releaseEscrow } from "@/lib/escrow";
import { json } from "@/lib/http";
import { appButton, storedAppUrl, telegramApi, webhookAuthorized } from "@/lib/telegram";

export const dynamic = "force-dynamic";

type TelegramFrom = { id?: number; first_name?: string; username?: string; language_code?: string };

type Update = {
  message?: {
    chat?: { id?: number; type?: string };
    from?: TelegramFrom;
    text?: string;
  };
  callback_query?: {
    id: string;
    data?: string;
    from?: TelegramFrom;
    message?: { chat?: { id?: number } };
  };
};

async function rememberTelegramLang(from: TelegramFrom | undefined) {
  if (!from?.id || !from.language_code) return;
  await sql(
    "update users set language = coalesce(language, $2) where telegram_id = $1",
    [String(from.id), botLang(from.language_code)],
  );
}

async function reply(chatId: number, text: string, appUrl: string, lang: ReturnType<typeof botLang>, listingId?: string) {
  await telegramApi("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: appUrl ? appButton(appUrl, listingId, lang) : undefined,
    disable_web_page_preview: true,
  });
}

async function handleCallback(update: NonNullable<Update["callback_query"]>) {
  const data = update.data ?? "";
  const fromId = update.from?.id ? String(update.from.id) : "";
  const lang = update.from?.language_code ? botLang(update.from.language_code) : await langForTelegramId(fromId);
  await rememberTelegramLang(update.from);
  const match = /^(confirm_pay|confirm_recv):(ord_[a-z0-9_]+)$/i.exec(data);
  if (!match || !fromId) {
    await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "unknownAction") });
    return;
  }
  const users = await sql<{ id: string }>("select id from users where telegram_id = $1", [fromId]);
  const userId = users[0]?.id;
  const orders = await sql<{ id: string; buyer_id: string; seller_id: string; status: string; payment_confirmed_at: string | null }>(
    "select id, buyer_id, seller_id, status, payment_confirmed_at from orders where id = $1",
    [match[2]],
  );
  const order = orders[0];
  if (!userId || !order) {
    await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "missingOrder") });
    return;
  }
  try {
    const escrow = await ensureEscrow(order.id);
    if (match[1] === "confirm_pay") {
      await markDelivered(escrow, userId, "");
      await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "paymentConfirmed") });
      return;
    }
    if (escrow.buyer_id !== userId || escrow.state !== "delivered") {
      await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "cannotConfirmDelivery") });
      return;
    }
    await releaseEscrow(escrow, userId, "buyer_release");
    await telegramApi("answerCallbackQuery", { callback_query_id: update.id, text: botText(lang, "orderCompleted") });
  } catch {
    await telegramApi("answerCallbackQuery", {
      callback_query_id: update.id,
      text: botText(lang, match[1] === "confirm_pay" ? "cannotConfirmPay" : "cannotConfirmDelivery"),
    });
  }
}

export async function POST(request: Request) {
  if (!botToken()) return json({ ok: false, error: "bot_token_missing" }, 503);
  if (!webhookAuthorized(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  const update = (await request.json().catch(() => null)) as Update | null;
  if (!update) return json({ ok: true });

  if (update.callback_query) {
    await handleCallback(update.callback_query);
    return json({ ok: true });
  }

  const chatId = update.message?.chat?.id;
  const text = update.message?.text?.trim() ?? "";
  if (!chatId || !text.startsWith("/")) return json({ ok: true });

  const lang = botLang(update.message?.from?.language_code);
  await rememberTelegramLang(update.message?.from);
  const appUrl = await storedAppUrl();
  const command = text.split(/\s+/)[0]?.split("@")[0] ?? "";
  const payload = text.split(/\s+/)[1] ?? "";

  if (command === "/start") {
    const loginMatch = /^login_([0-9a-f]{32})$/i.exec(payload);
    if (loginMatch) {
      const from = update.message?.from;
      if (!from?.id) {
        await telegramApi("sendMessage", { chat_id: chatId, text: botText(lang, "loginExpired") });
        return json({ ok: true });
      }
      const confirmed = await confirmTelegramLogin(loginMatch[1].toLowerCase(), {
        id: from.id,
        username: from.username,
        first_name: from.first_name,
        language_code: from.language_code,
      });
      if (!confirmed) {
        await telegramApi("sendMessage", { chat_id: chatId, text: botText(lang, "loginExpired") });
        return json({ ok: true });
      }
      const loginBase = appUrl || process.env.PQ_BASE_URL?.trim() || "http://127.0.0.1:3000";
      const loginUrl = `${loginBase.replace(/\/$/, "")}/#login_code=${confirmed.code}`;
      await telegramApi("sendMessage", {
        chat_id: chatId,
        text: botText(lang, "loginReady"),
        reply_markup: {
          inline_keyboard: [[{ text: botText(lang, "loginOpen"), url: loginUrl }]],
        },
        disable_web_page_preview: true,
      });
      return json({ ok: true });
    }
    const listingMatch = /^listing_(lst_[a-z0-9_]+)$/i.exec(payload);
    if (listingMatch) {
      await reply(chatId, botText(lang, "listingReady"), appUrl, lang, listingMatch[1]);
    } else {
      await reply(chatId, botText(lang, "start"), appUrl, lang);
    }
    return json({ ok: true });
  }
  if (command === "/market") {
    await reply(chatId, botText(lang, "market"), appUrl, lang);
    return json({ ok: true });
  }
  if (command === "/sell") {
    await reply(chatId, botText(lang, "sell"), appUrl ? `${appUrl}/?tab=sell` : appUrl, lang);
    return json({ ok: true });
  }
  if (command === "/orders") {
    await reply(chatId, botText(lang, "orders"), appUrl ? `${appUrl}/?tab=orders` : appUrl, lang);
    return json({ ok: true });
  }
  if (command === "/help") {
    await telegramApi("sendMessage", {
      chat_id: chatId,
      text: botText(lang, "help"),
    });
    return json({ ok: true });
  }
  if (command === "/admin") {
    const fromId = update.message?.from?.id ? String(update.message.from.id) : "";
    if (!isVerifiedAdminIdentity(fromId)) {
      await telegramApi("sendMessage", { chat_id: chatId, text: botText(lang, "adminOnly") });
      return json({ ok: true });
    }
    const issued = await issueAdminOtp();
    if (!issued.sent) {
      await telegramApi("sendMessage", { chat_id: chatId, text: botText(lang, "adminOtpHint") });
    }
    return json({ ok: true });
  }
  return json({ ok: true });
}
