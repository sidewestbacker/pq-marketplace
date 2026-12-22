import { requireUser, isResponse, json } from "@/lib/http";
import { sql } from "@/lib/db";
import { encodeCashuPaymentRequest } from "@/lib/cashu";
import { quoteLightning } from "@/lib/lnurl";
import { fiatForSats, getRates } from "@/lib/rates";
import { splitPrice } from "@/lib/fees";
import { ensureChainQuote, ensureEscrow, ensureSolanaReference, publicEscrow } from "@/lib/escrow";
import { formatChainAmount, solanaPayUri } from "@/lib/payment-verify";
import { ensureCustomerWallets, walletIsFrozen } from "@/lib/wallets";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (await walletIsFrozen(user.id)) return json({ error: "wallet_frozen" }, 403);
  const { id } = await context.params;
  const orders = await sql<{
    id: string;
    buyer_id: string;
    seller_id: string;
    listing_id: string;
    price_sats: number;
    status: string;
    expires_at: string | null;
  }>("select id, buyer_id, seller_id, listing_id, price_sats, status, expires_at from orders where id = $1", [id]);
  const order = orders[0];
  if (!order || (order.buyer_id !== user.id && order.seller_id !== user.id)) return json({ error: "not_found" }, 404);

  const escrow = await ensureEscrow(order.id);
  const split = splitPrice(Number(order.price_sats), Number(escrow.fee_percent));
  const listings = await sql<{ title_pl: string; lightning_address: string | null }>(
    "select title_pl, lightning_address from listings where id = $1",
    [order.listing_id],
  );
  const seller = await sql<{ lightning_address: string | null }>(
    "select lightning_address from users where id = $1",
    [order.seller_id],
  );
  const sellerBey = (listings[0]?.lightning_address || seller[0]?.lightning_address || "").trim().toLowerCase();
  const sellerWallet = await ensureCustomerWallets(order.seller_id);
  const sellerQuote = sellerBey
    ? await quoteLightning({ lightningAddress: sellerBey, amountSats: split.sellerSats, demo: false })
    : null;
  const feeQuote = await quoteLightning({
    lightningAddress: split.feeAddress,
    amountSats: split.feeSats,
    demo: false,
  });
  const chainQuote = order.buyer_id === user.id ? await ensureChainQuote(escrow) : null;
  const solAmount = chainQuote ? formatChainAmount(chainQuote.solanaLamports, 9) : null;
  const solReference = order.buyer_id === user.id ? await ensureSolanaReference(escrow) : null;
  const solUri = solAmount && solReference
    ? solanaPayUri(sellerWallet.solanaAddress, solAmount, "POST QUANTUM MARKETPLACE", order.id, solReference)
    : `solana:${sellerWallet.solanaAddress}`;
  const origin = new URL(request.url).origin;
  const cashuRequest = encodeCashuPaymentRequest({
    id: order.id,
    amountSats: Number(order.price_sats),
    mint: origin,
    description: listings[0]?.title_pl ?? order.id,
  });
  const rates = await getRates();
  return json({
    orderId: order.id,
    status: escrow.state,
    priceSats: split.priceSats,
    sellerSats: split.sellerSats,
    feeSats: split.feeSats,
    feePercent: split.feePercent,
    feeAddress: split.feeAddress,
    fiat: fiatForSats(split.priceSats, rates),
    sellerFiat: fiatForSats(split.sellerSats, rates),
    feeFiat: fiatForSats(split.feeSats, rates),
    expiresAt: order.expires_at,
    escrow: publicEscrow(escrow),
    sellerBey: sellerBey || null,
    sellerPayment: sellerQuote
      ? {
          address: sellerBey,
          amountSats: split.sellerSats,
          qrPayload: sellerQuote.qrPayload,
          copy: sellerQuote.copy,
          deepLink: sellerQuote.deepLink,
        }
      : null,
    feePayment: {
      address: split.feeAddress,
      amountSats: split.feeSats,
      qrPayload: feeQuote.qrPayload,
      copy: feeQuote.copy,
      deepLink: feeQuote.deepLink,
    },
    cashu: {
      request: cashuRequest,
      qrPayload: cashuRequest,
      deepLink: `cashu:${cashuRequest}`,
      mint: origin,
      copy: cashuRequest,
    },
    preferredNetwork: "solana",
    solana: {
      address: sellerWallet.solanaAddress,
      amount: solAmount,
      amountSats: split.sellerSats,
      reference: solReference,
      memo: order.id,
      qrPayload: solUri,
      deepLink: solUri,
      copy: sellerWallet.solanaAddress,
    },
  });
}
