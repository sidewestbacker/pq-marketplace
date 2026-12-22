import { publicUser, reservedBeyAddress, reservedIdentity } from "@/lib/auth";
import { isResponse, json, readBody, requireUser } from "@/lib/http";
import { sql } from "@/lib/db";
import { cleanText, isLightningAddress, mintForLightningPay, normalizeBeyAddress, normalizeBtcAddress, normalizeLightningPay, normalizeXmrAddress } from "@/lib/validate";
import { isOnlinePlace, normalizePlace } from "@/lib/cities";
import { rememberLocation } from "@/lib/locations";
import { ensureCustomerWallets } from "@/lib/wallets";
import { normalizeLang } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const wallet = await ensureCustomerWallets(user.id);
  const { participation } = await import("@/lib/pqm");
  const { refreshOnchainPqm } = await import("@/lib/chain-balances");
  await refreshOnchainPqm(user.id, wallet.solanaAddress).catch(() => 0);
  const pqm = await participation(user.id);
  const frozen = await sql<{ wallet_frozen: boolean; sats_balance: string | number }>(
    "select wallet_frozen, sats_balance from users where id = $1",
    [user.id],
  );
  const stats = await sql<{ sales: string; rating: string | null; reviews: string }>(
    `select
      (select count(*) from orders where seller_id = $1 and status in ('completed', 'released')) as sales,
      (select round(avg(rating)::numeric, 1) from reviews where seller_id = $1) as rating,
      (select count(*) from reviews where seller_id = $1) as reviews`,
    [user.id],
  );
  const reviews = await sql<{ rating: number; comment: string | null; display_name: string; created_at: string }>(
    `select r.rating, r.comment, u.display_name, r.created_at
     from reviews r join users u on u.id = r.buyer_id
     where r.seller_id = $1
     order by r.created_at desc limit 8`,
    [user.id],
  );
  return json({
    user: publicUser(user),
    wallet: {
      solanaAddress: wallet.solanaAddress,
      preferredNetwork: wallet.preferredNetwork,
      encryption: wallet.encryption,
    },
    pqm,
    walletFrozen: Boolean(frozen[0]?.wallet_frozen),
    satsBalance: Number(frozen[0]?.sats_balance ?? 0),
    stats: {
      sales: Number(stats[0]?.sales ?? 0),
      rating: stats[0]?.rating ? Number(stats[0].rating) : null,
      reviews: Number(stats[0]?.reviews ?? 0),
    },
    reviews,
  });
}

export async function PATCH(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);
  const language = body.language === undefined ? null : normalizeLang(body.language);
  if (body.language !== undefined && !language) return json({ error: "invalid_language" }, 400);
  const profileKeys = ["displayName", "lightningAddress", "beyWalletAddress", "ecashAddress", "lightningPay", "cashuMint", "cashuMintUrl", "cashuRequest", "cashuAddress", "nostrNip05", "xmrAddress", "btcAddress", "defaultCity", "defaultRegion"];
  const languageOnly = language !== null && profileKeys.every((key) => body[key] === undefined);
  if (languageOnly) {
    await sql("update users set language = $2 where id = $1", [user.id, language]);
    const rows = await sql<{ language: string | null }>("select language from users where id = $1", [user.id]);
    return json({ user: publicUser({ ...user, language: rows[0]?.language ?? language }) });
  }
  const beyInput = body.ecashAddress !== undefined ? body.ecashAddress : body.beyWalletAddress !== undefined ? body.beyWalletAddress : body.lightningAddress;
  const payInput = body.lightningPay;
  const paymentSave = beyInput !== undefined || payInput !== undefined;
  const lightningAddress = beyInput === undefined ? user.lightningAddress ?? "" : normalizeBeyAddress(cleanText(beyInput, 160));
  const lightningPay = payInput === undefined ? user.lightningPay ?? "" : normalizeLightningPay(cleanText(payInput, 180));
  const cashuMint = mintForLightningPay(lightningPay || "") || (user.cashuMint ?? "");
  const cashuRequest = lightningAddress?.startsWith("npub1") ? lightningAddress : (user.cashuRequest ?? "");
  const nostrNip05 = body.nostrNip05 === undefined ? user.nostrNip05 ?? "" : cleanText(body.nostrNip05, 120).toLowerCase();
  const xmrAddress = body.xmrAddress === undefined ? user.xmrAddress ?? "" : normalizeXmrAddress(cleanText(body.xmrAddress, 180));
  const btcAddress = body.btcAddress === undefined ? user.btcAddress ?? "" : normalizeBtcAddress(cleanText(body.btcAddress, 140));
  const displayName = cleanText(body.displayName, 80);
  const wantsLocation = body.defaultCity !== undefined || body.defaultRegion !== undefined;
  const requestedRegion = body.defaultRegion === undefined ? user.defaultRegion ?? "" : normalizePlace(body.defaultRegion);
  const requestedCity = body.defaultCity === undefined ? user.defaultCity ?? "" : normalizePlace(body.defaultCity);
  if (wantsLocation && ((cleanText(body.defaultRegion, 80) && !requestedRegion) || (cleanText(body.defaultCity, 80) && !requestedCity))) {
    return json({ error: "invalid_location" }, 400);
  }
  const clearingLocation = wantsLocation && !cleanText(body.defaultRegion ?? "", 80) && !cleanText(body.defaultCity ?? "", 80);
  const place = !wantsLocation || clearingLocation
    ? null
    : isOnlinePlace(requestedRegion) || isOnlinePlace(requestedCity)
      ? null
      : await rememberLocation(requestedRegion, requestedCity);
  if (wantsLocation && !clearingLocation && !place) return json({ error: "invalid_location" }, 400);
  if (displayName && reservedIdentity(displayName)) return json({ error: "reserved_handle" }, 409);
  if (lightningAddress === null) return json({ error: "invalid_lightning" }, 400);
  if (lightningPay === null) return json({ error: "invalid_lightning_pay" }, 400);
  if (xmrAddress === null) return json({ error: "invalid_xmr_address" }, 400);
  if (btcAddress === null) return json({ error: "invalid_btc_address" }, 400);
  if (paymentSave && (!lightningAddress || !lightningPay)) return json({ error: "payment_addresses_required" }, 400);
  if (reservedBeyAddress(lightningAddress) || reservedBeyAddress(lightningPay) || reservedBeyAddress(nostrNip05)) return json({ error: "reserved_address" }, 409);
  if (lightningAddress) {
    const taken = await sql<{ id: string }>("select id from users where lower(lightning_address) = $1 and id <> $2 limit 1", [lightningAddress, user.id]);
    if (taken[0]) return json({ error: "address_taken" }, 409);
  }
  if (lightningPay) {
    const taken = await sql<{ id: string }>("select id from users where lower(lightning_pay) = $1 and id <> $2 limit 1", [lightningPay, user.id]);
    if (taken[0]) return json({ error: "address_taken" }, 409);
  }
  if (nostrNip05) {
    const taken = await sql<{ id: string }>("select id from users where lower(nostr_nip05) = $1 and id <> $2 limit 1", [nostrNip05, user.id]);
    if (taken[0]) return json({ error: "address_taken" }, 409);
  }
  if (nostrNip05 && !isLightningAddress(nostrNip05)) return json({ error: "invalid_nip05" }, 400);
  await sql(
    `update users set
      display_name = coalesce(nullif($2, ''), display_name),
      lightning_address = nullif($3, ''),
      lightning_pay = nullif($4, ''),
      cashu_mint = nullif($5, ''),
      cashu_request = nullif($6, ''),
      nostr_nip05 = nullif($7, ''),
      xmr_address = nullif($8, ''),
      btc_address = nullif($9, ''),
      default_city = case when $10::boolean then nullif($11, '') else default_city end,
      default_region = case when $10::boolean then nullif($12, '') else default_region end,
      language = coalesce($13, language)
     where id = $1`,
    [user.id, displayName, lightningAddress, lightningPay, cashuMint, cashuRequest, nostrNip05, xmrAddress, btcAddress, wantsLocation, place?.city ?? "", place?.region ?? "", language],
  );
  const rows = await sql<{
    id: string;
    telegram_id: string | null;
    username: string | null;
    display_name: string;
    photo_url: string | null;
    lightning_address: string | null;
    lightning_pay: string | null;
    cashu_mint: string | null;
    cashu_request: string | null;
    nostr_nip05: string | null;
    xmr_address?: string | null;
    btc_address?: string | null;
    evm_address?: string | null;
    cake_wallet_address?: string | null;
    cake_wallet_chain?: string | null;
    auth_provider?: string | null;
    default_city: string | null;
    default_region: string | null;
    language: string | null;
    is_demo: boolean;
  }>("select * from users where id = $1", [user.id]);
  const row = rows[0];
  return json({
    user: publicUser({
      id: row.id,
      telegramId: row.telegram_id,
      username: row.username,
      displayName: row.display_name,
      photoUrl: row.photo_url,
      lightningAddress: row.lightning_address,
      lightningPay: row.lightning_pay,
      cashuMint: row.cashu_mint,
      cashuRequest: row.cashu_request,
      nostrNip05: row.nostr_nip05,
      xmrAddress: row.xmr_address ?? null,
      btcAddress: row.btc_address ?? null,
      evmAddress: row.evm_address ?? null,
      cakeWalletAddress: row.cake_wallet_address ?? null,
      cakeWalletChain: row.cake_wallet_chain ?? null,
      authProvider: row.auth_provider || user.authProvider,
      defaultCity: row.default_city,
      defaultRegion: row.default_region,
      language: row.language,
      isDemo: row.is_demo,
      kind: user.kind,
    }),
  });
}
