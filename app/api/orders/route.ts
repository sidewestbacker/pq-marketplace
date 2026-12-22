import { requireUser, isResponse, json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { botText, langForTelegramId } from "@/lib/bot-copy";
import { notifyUser, appButton, storedAppUrl } from "@/lib/telegram";
import { mapOrder, ORDER_SELECT, type OrderRow } from "@/lib/orders";
import { ensureEscrow, escrowTimeline, publicEscrow, sweepAutoRelease } from "@/lib/escrow";
import { splitFromStored, splitPrice } from "@/lib/fees";
import { isOnlinePlace } from "@/lib/cities";
import { fiatForSats, getRates } from "@/lib/rates";
import { solSplitForSats } from "@/lib/payment-verify";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  await sweepAutoRelease();
  const rows = await sql<OrderRow>(
    `${ORDER_SELECT} where o.buyer_id = $1 or o.seller_id = $1 order by o.created_at desc limit 80`,
    [user.id],
  );
  const rates = await getRates();
  const orders = [];
  for (const row of rows) {
    const escrow = await ensureEscrow(row.id);
    const split = splitFromStored(Number(escrow.price_sats), Number(escrow.seller_sats), Number(escrow.fee_sats), Number(escrow.dev_sats ?? 0));
    const sol = await solSplitForSats(split.priceSats, split.feeSats, split.devSats).catch(() => null);
    orders.push({
      ...mapOrder(row, user.id),
      fiat: fiatForSats(Number(row.price_sats), rates),
      escrow: publicEscrow(escrow),
      timeline: await escrowTimeline(escrow.id),
      split: {
        ...split,
        sellerFiat: fiatForSats(split.sellerSats, rates),
        feeFiat: fiatForSats(split.feeSats, rates),
        devFiat: fiatForSats(split.devSats, rates),
        ownerFiat: fiatForSats(split.ownerSats, rates),
        sellerSol: sol?.sellerSol ?? null,
        feeSol: sol?.feeSol ?? null,
        devSol: sol?.devSol ?? null,
        ownerSol: sol?.ownerSol ?? null,
      },
    });
  }
  return json({ orders });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const frozen = await sql<{ wallet_frozen: boolean }>("select wallet_frozen from users where id = $1", [user.id]);
  if (frozen[0]?.wallet_frozen) return json({ error: "wallet_frozen" }, 403);
  const body = await readBody(request).catch(() => null);
  const listingId = typeof body?.listingId === "string" ? body.listingId : "";
  if (!/^lst_[a-z0-9_]+$/i.test(listingId)) return json({ error: "not_found" }, 404);

  const listings = await sql<{
    id: string;
    seller_id: string;
    price_sats: number;
    status: string;
    title_pl: string;
    type: string;
    city: string | null;
    region: string | null;
  }>("select id, seller_id, price_sats, status, title_pl, type, city, region from listings where id = $1", [listingId]);
  const listing = listings[0];
  if (!listing || listing.status !== "active" || listing.type !== "physical" || !listing.city || !listing.region || isOnlinePlace(listing.city) || isOnlinePlace(listing.region)) {
    return json({ error: "not_found" }, 404);
  }
  if (listing.seller_id === user.id) return json({ error: "own_listing" }, 400);

  const open = await sql<{ id: string }>(
    `select id from orders where listing_id = $1 and buyer_id = $2 and status in ('awaiting_funding', 'awaiting_payment', 'payment_submitted', 'funded_locked', 'paid_pending', 'delivered', 'disputed') limit 1`,
    [listingId, user.id],
  );
  if (open[0]) return json({ orderId: open[0].id, reused: true });

  const id = newId("ord");
  const expires = new Date(Date.now() + 30 * 60_000).toISOString();
  await sql(
    `insert into orders (id, listing_id, buyer_id, seller_id, price_sats, status, expires_at)
     values ($1, $2, $3, $4, $5, 'awaiting_funding', $6)`,
    [id, listing.id, user.id, listing.seller_id, listing.price_sats, expires],
  );
  await ensureEscrow(id);

  const seller = await sql<{ telegram_id: string | null }>("select telegram_id from users where id = $1", [listing.seller_id]);
  const appUrl = await storedAppUrl();
  const lang = await langForTelegramId(seller[0]?.telegram_id);
  const split = splitPrice(Number(listing.price_sats));
  await notifyUser(
    seller[0]?.telegram_id ?? null,
    `${botText(lang, "newOrder")} ${id}\n${listing.title_pl}\n${listing.price_sats} sats\n${split.sellerSats} + ${split.feeSats}\n${botText(lang, "awaiting")}`,
    appUrl ? appButton(appUrl, undefined, lang) : undefined,
  );

  return json({ orderId: id, reused: false });
}
