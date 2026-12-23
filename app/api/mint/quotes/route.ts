import { requireUser, isResponse, json, PayloadTooLargeError, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { allowRateDb } from "@/lib/rate-limit";
import { createMintQuote } from "@/lib/mint";
import { quoteLightning } from "@/lib/lnurl";
import { platformFeeAddress } from "@/lib/fees";
import { fiatForSats, getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const rows = await sql<{
    id: string;
    amount: number;
    state: string;
    payment_note: string | null;
    expiry: string | number;
  }>(
    `select id, amount, state, payment_note, expiry
     from mint_quotes
     where user_id = $1 and kind = 'mint' and coalesce(purpose, 'mint') = 'mint'
     order by created_at desc limit 12`,
    [user.id],
  );
  const rates = await getRates();
  return json({
    quotes: rows.map((row) => ({
      id: row.id,
      amount: Number(row.amount),
      fiat: fiatForSats(Number(row.amount), rates),
      state: row.state,
      paymentNote: row.payment_note,
      expiry: Number(row.expiry),
    })),
  });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!(await allowRateDb(`mint-quote:${user.id}`, 8, 60 * 60_000))) return json({ error: "rate_limited" }, 429);
  let body: Record<string, unknown>;
  try {
    body = await readBody(request, 8 * 1024);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return json({ error: "payload_too_large" }, 413);
    return json({ error: "invalid_body" }, 400);
  }
  const amount = Number(body?.amount);
  try {
    const quote = await createMintQuote(amount, undefined, user.id);
    const feeAddress = platformFeeAddress();
    const payment = await quoteLightning({ lightningAddress: feeAddress, amountSats: quote.amount, demo: false });
    const rates = await getRates();
    return json({
      ...quote,
      feeAddress,
      fiat: fiatForSats(quote.amount, rates),
      payment: {
        address: feeAddress,
        amountSats: quote.amount,
        qrPayload: payment.qrPayload,
        copy: payment.copy,
        deepLink: payment.deepLink,
      },
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "invalid_amount" }, 400);
  }
}
