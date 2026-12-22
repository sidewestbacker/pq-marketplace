import { botToken, chatId, webhookSecret } from "./config";
import { botText } from "./bot-copy";
import { telegramLocation } from "./cities";
import { sql } from "./db";
import type { Lang } from "./i18n";

type TelegramResult = { ok: boolean; description?: string; result?: unknown };

export async function telegramApi(method: string, body: Record<string, unknown>): Promise<TelegramResult> {
  const token = botToken();
  if (!token) return { ok: false, description: "TELEGRAM_BOT_TOKEN is not configured" };
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const json = (await response.json()) as TelegramResult;
  return json;
}

export async function notifyUser(telegramId: string | null, text: string, replyMarkup?: unknown): Promise<void> {
  if (!telegramId || !botToken()) return;
  await telegramApi("sendMessage", {
    chat_id: telegramId,
    text,
    reply_markup: replyMarkup,
    disable_web_page_preview: true,
  }).catch(() => undefined);
}

export function appButton(appUrl: string, listingId?: string, lang: Lang = "pl") {
  const url = listingId ? `${appUrl.replace(/\/$/, "")}/?listing=${encodeURIComponent(listingId)}` : appUrl;
  return {
    inline_keyboard: [[
      { text: listingId ? botText(lang, "openListing") : botText(lang, "openMarket"), url },
      { text: "Mini App", web_app: { url } },
    ]],
  };
}

export async function publishListing(listing: {
  id: string;
  title_pl: string;
  description_pl: string;
  price_sats: number;
  photo_url: string | null;
  city?: string | null;
  region?: string | null;
  group_name?: string | null;
  appUrl: string;
}): Promise<boolean> {
  if (!botToken()) return false;
  const caption = [
    `POST QUANTUM MARKETPLACE`,
    ``,
    `${listing.title_pl}`,
    telegramLocation(listing.region, listing.city),
    listing.group_name ? listing.group_name : "",
    `${listing.price_sats.toLocaleString("pl-PL")} sats`,
    ``,
    listing.description_pl.slice(0, 280),
  ].filter((line, index, lines) => line !== "" || lines[index - 1] !== "").join("\n");
  const markup = appButton(listing.appUrl, listing.id);
  const photo = listing.photo_url?.startsWith("https://") ? listing.photo_url : null;
  const result = photo
    ? await telegramApi("sendPhoto", {
        chat_id: chatId(),
        photo,
        caption,
        reply_markup: markup,
      })
    : await telegramApi("sendMessage", {
        chat_id: chatId(),
        text: caption,
        reply_markup: markup,
        disable_web_page_preview: true,
      });
  if (!result.ok) return false;
  const messageId = (result.result as { message_id?: number } | undefined)?.message_id;
  if (messageId) {
    await sql("update listings set telegram_message_id = $2 where id = $1", [listing.id, messageId]);
  }
  return true;
}

export async function rememberAppUrl(appUrl: string): Promise<void> {
  await sql(
    `insert into bot_state (key, value, updated_at) values ('app_url', $1, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [appUrl],
  );
}

export async function storedAppUrl(): Promise<string> {
  const rows = await sql<{ value: string }>("select value from bot_state where key = 'app_url'");
  return rows[0]?.value ?? "";
}

export function webhookAuthorized(header: string | null): boolean {
  const secret = webhookSecret();
  if (!secret) return false;
  return header === secret;
}
