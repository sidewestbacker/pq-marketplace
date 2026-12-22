import { requireUser, isResponse, json } from "@/lib/http";
import { sql } from "@/lib/db";
import { quoteLightning } from "@/lib/lnurl";
import { fiatForSats, getRates } from "@/lib/rates";
import { btcFromSats, cakeBitcoinUri, cakeMoneroUri, xmrFromSats } from "@/lib/money";
import { splitFromStored } from "@/lib/fees";
import { ensureChainQuote, ensureEscrow, ensureSolanaReference, escrowWallets, publicEscrow } from "@/lib/escrow";
import { formatChainAmount, solanaPayUri, splitLamports } from "@/lib/payment-verify";
import { devFundWalletAddress, feeWalletAddress } from "@/lib/fee-settlement";
import { walletIsFrozen } from "@/lib/wallets";
import { isLightningAddress } from "@/lib/validate";
import { ADMIN_ECASH, ADMIN_LIGHTNING, ADMIN_NPUB, ADMIN_RECEIVING_MINT } from "@/lib/donations";

export const dynamic = "force-dynamic";

async function destinationQuote(address: string, amountSats: number) {
  if (!address) return null;
  if (isLightningAddress(address)) {
    const quote = await quoteLightning({ lightningAddress: address, amountSats, demo: false });
    return {
      address,
      amountSats,
      qrPayload: quote.qrPayload,
      copy: quote.copy,
      deepLink: quote.deepLink,
    };
  }
  return {
    address,
    amountSats,
    qrPayload: address,
    copy: address,
    deepLink: address,
  };
}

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
  const split = splitFromStored(Number(escrow.price_sats), Number(escrow.seller_sats), Number(escrow.fee_sats), Number(escrow.dev_sats ?? 0));
  const listings = await sql<{ lightning_address: string | null; lightning_pay: string | null; cashu_mint: string | null; cashu_request: string | null }>(
    "select lightning_address, lightning_pay, cashu_mint, cashu_request from listings where id = $1",
    [order.listing_id],
  );
  const seller = await sql<{ lightning_address: string | null; lightning_pay: string | null; cashu_mint: string | null; cashu_request: string | null; xmr_address?: string | null; btc_address?: string | null }>(
    "select lightning_address, lightning_pay, cashu_mint, cashu_request, xmr_address, btc_address from users where id = $1",
    [order.seller_id],
  );
  const sellerEcash = (listings[0]?.lightning_address || seller[0]?.lightning_address || "").trim();
  const sellerLightning = (listings[0]?.lightning_pay || seller[0]?.lightning_pay || "").trim().toLowerCase();
  const sellerCashuMint = (listings[0]?.cashu_mint || seller[0]?.cashu_mint || "").trim();
  const sellerCashuAddress = (listings[0]?.cashu_request || seller[0]?.cashu_request || sellerEcash).trim();
  const sellerXmr = (seller[0]?.xmr_address || "").trim();
  const sellerBtc = (seller[0]?.btc_address || "").trim();
  const escrowWallet = await escrowWallets();
  const adminAddress = await feeWalletAddress();
  const devAddress = await devFundWalletAddress();
  const sellerPayment = await destinationQuote(sellerEcash, split.sellerSats);
  const sellerLightningPayment = await destinationQuote(sellerLightning, split.sellerSats);
  const feeQuote = await quoteLightning({
    lightningAddress: ADMIN_ECASH,
    amountSats: Math.max(1, split.feeSats),
    demo: false,
  });
  const devQuote = await quoteLightning({
    lightningAddress: ADMIN_ECASH,
    amountSats: Math.max(1, split.devSats),
    demo: false,
  });
  const feeLightningQuote = await quoteLightning({
    lightningAddress: ADMIN_LIGHTNING,
    amountSats: Math.max(1, split.feeSats),
    demo: false,
  });
  const devLightningQuote = await quoteLightning({
    lightningAddress: ADMIN_LIGHTNING,
    amountSats: Math.max(1, split.devSats),
    demo: false,
  });
  const chainQuote = order.buyer_id === user.id ? await ensureChainQuote(escrow) : null;
  const lamportSplit = chainQuote ? splitLamports(BigInt(chainQuote.solanaLamports), split.feeSats, split.priceSats, split.devSats) : null;
  const solAmount = lamportSplit ? formatChainAmount(lamportSplit.sellerLamports.toString(), 9) : null;
  const feeSolAmount = lamportSplit ? formatChainAmount(lamportSplit.feeLamports.toString(), 9) : null;
  const devSolAmount = lamportSplit ? formatChainAmount(lamportSplit.devLamports.toString(), 9) : null;
  const ownerSolAmount = lamportSplit ? formatChainAmount(lamportSplit.ownerLamports.toString(), 9) : null;
  const totalSolAmount = chainQuote ? formatChainAmount(chainQuote.solanaLamports, 9) : null;
  const solReference = order.buyer_id === user.id ? await ensureSolanaReference(escrow) : null;
  const solUri = totalSolAmount && solReference
    ? solanaPayUri(escrowWallet.solanaAddress, totalSolAmount, "POST QUANTUM MARKETPLACE", order.id, solReference)
    : `solana:${escrowWallet.solanaAddress}`;
  const cashuCopy = sellerCashuAddress || sellerCashuMint;
  const rates = await getRates();
  const xmrAmount = xmrFromSats(split.priceSats, rates);
  const btcAmount = btcFromSats(split.priceSats);
  return json({
    cakeWallet: {
      xmr: {
        address: sellerXmr || null,
        amount: xmrAmount,
        uri: sellerXmr ? cakeMoneroUri(sellerXmr, xmrAmount, `PQM-${order.id}`) : null,
        fiat: fiatForSats(split.priceSats, rates),
      },
      btc: {
        address: sellerBtc || null,
        amount: btcAmount,
        uri: sellerBtc ? cakeBitcoinUri(sellerBtc, btcAmount, `PQM-${order.id}`) : null,
        fiat: fiatForSats(split.priceSats, rates),
      },
    },
    orderId: order.id,
    status: escrow.state,
    priceSats: split.priceSats,
    sellerSats: split.sellerSats,
    feeSats: split.feeSats,
    devSats: split.devSats,
    ownerSats: split.ownerSats,
    feePercent: split.feePercent,
    devPercent: split.devPercent,
    feeAddress: ADMIN_ECASH,
    devFiat: fiatForSats(split.devSats, rates),
    ownerFiat: fiatForSats(split.ownerSats, rates),
    feeLightning: ADMIN_LIGHTNING,
    feeNpub: ADMIN_NPUB,
    receivingMint: ADMIN_RECEIVING_MINT,
    fiat: fiatForSats(split.priceSats, rates),
    sellerFiat: fiatForSats(split.sellerSats, rates),
    feeFiat: fiatForSats(split.feeSats, rates),
    expiresAt: order.expires_at,
    escrow: publicEscrow(escrow),
    sellerBey: sellerEcash || null,
    sellerLightning: sellerLightning || null,
    sellerPayment,
    sellerLightningPayment,
    feePayment: {
      address: ADMIN_ECASH,
      amountSats: split.feeSats,
      qrPayload: feeQuote.qrPayload,
      copy: feeQuote.copy,
      deepLink: feeQuote.deepLink,
    },
    feeLightningPayment: {
      address: ADMIN_LIGHTNING,
      amountSats: split.feeSats,
      qrPayload: feeLightningQuote.qrPayload,
      copy: feeLightningQuote.copy,
      deepLink: feeLightningQuote.deepLink,
    },
    devPayment: {
      address: ADMIN_ECASH,
      amountSats: split.devSats,
      qrPayload: devQuote.qrPayload,
      copy: devQuote.copy,
      deepLink: devQuote.deepLink,
    },
    devLightningPayment: {
      address: ADMIN_LIGHTNING,
      amountSats: split.devSats,
      qrPayload: devLightningQuote.qrPayload,
      copy: devLightningQuote.copy,
      deepLink: devLightningQuote.deepLink,
    },
    cashu: {
      request: sellerCashuAddress,
      qrPayload: cashuCopy,
      deepLink: sellerCashuAddress ? (sellerCashuAddress.startsWith("cashu:") ? sellerCashuAddress : `cashu:${sellerCashuAddress}`) : sellerCashuMint,
      mint: sellerCashuMint || null,
      address: sellerCashuAddress || null,
      copy: cashuCopy,
    },
    preferredNetwork: "solana",
    solana: {
      address: escrowWallet.solanaAddress,
      amount: solAmount,
      feeAmount: ownerSolAmount,
      feeSol: feeSolAmount,
      devSol: devSolAmount,
      ownerSol: ownerSolAmount,
      totalAmount: totalSolAmount,
      amountSats: split.sellerSats,
      feeSats: split.feeSats,
      devSats: split.devSats,
      adminAddress,
      devAddress,
      status: escrowWallet.status,
      live: escrowWallet.live,
      reference: solReference,
      memo: order.id,
      qrPayload: solUri,
      deepLink: solUri,
      copy: escrowWallet.solanaAddress,
    },
  });
}
