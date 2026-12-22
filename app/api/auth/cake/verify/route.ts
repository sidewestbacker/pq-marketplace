import { json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { createSessionForUser, publicUser, readSession, reservedIdentity, setSessionCookie } from "@/lib/auth";
import { ensureCustomerWallets } from "@/lib/wallets";
import { isCakeAuthChain, verifyCakeSignature } from "@/lib/cake-auth";
import { cleanText, normalizeXmrAddress } from "@/lib/validate";

export const dynamic = "force-dynamic";

type ChallengeRow = {
  id: string;
  chain: string;
  address: string;
  message: string;
  used: boolean;
  expires_at: string | Date;
};

export async function POST(request: Request) {
  if (!(await allowRateDb(`cake-verify:${clientKey(request)}`, 20, 60_000))) {
    return json({ error: "rate_limited" }, 429);
  }
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);

  const challengeId = cleanText(body.challengeId, 80);
  const signature = typeof body.signature === "string" ? body.signature.trim() : "";
  if (!challengeId || signature.length < 20 || signature.length > 512) {
    return json({ error: "invalid_signature" }, 400);
  }

  const xmrRaw = body.xmrAddress === undefined ? "" : cleanText(body.xmrAddress, 180);
  const xmrAddress = xmrRaw ? normalizeXmrAddress(xmrRaw) : "";
  if (xmrRaw && xmrAddress === null) return json({ error: "invalid_xmr_address" }, 400);

  const rows = await sql<ChallengeRow>(
    `select id, chain, address, message, used, expires_at
     from cake_auth_challenges
     where id = $1
     limit 1`,
    [challengeId],
  );
  const challenge = rows[0];
  if (!challenge) return json({ error: "challenge_not_found" }, 404);
  if (challenge.used) return json({ error: "challenge_used" }, 400);
  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    return json({ error: "challenge_expired" }, 400);
  }
  if (!isCakeAuthChain(challenge.chain)) return json({ error: "invalid_chain" }, 400);

  const valid = verifyCakeSignature(challenge.chain, challenge.address, challenge.message, signature);
  if (!valid) return json({ error: "invalid_signature" }, 401);

  // Atomically consume the single-use challenge
  const consumed = await sql<{ id: string }>(
    `update cake_auth_challenges
     set used = true
     where id = $1 and used = false and expires_at > now()
     returning id`,
    [challenge.id],
  );
  if (!consumed[0]) return json({ error: "challenge_used" }, 400);

  const existing = await sql<{ id: string; telegram_id: string | null }>(
    `select id, telegram_id from users
     where lower(cake_wallet_address) = lower($1)
     limit 1`,
    [challenge.address],
  );

  // Security guard: Cake Wallet login can never take over a Telegram or admin account
  if (existing[0]?.telegram_id) {
    return json({ error: "account_conflict" }, 409);
  }

  let userId = existing[0]?.id;
  if (!userId) {
    userId = newId("cake");
    const requestedName = cleanText(body.displayName, 40);
    const shortAddr = `${challenge.address.slice(0, 6)}…${challenge.address.slice(-4)}`;
    const displayName =
      requestedName && !reservedIdentity(requestedName) ? requestedName : `Cake ${shortAddr}`;

    await sql(
      `insert into users (
         id, telegram_id, username, display_name, is_demo,
         auth_provider, cake_wallet_address, cake_wallet_chain,
         btc_address, evm_address, xmr_address
       )
       values ($1, null, null, $2, false, 'cake_wallet', $3, $4, $5, $6, nullif($7, ''))`,
      [
        userId,
        displayName,
        challenge.address,
        challenge.chain,
        challenge.chain === "btc" ? challenge.address : null,
        challenge.chain === "evm" ? challenge.address : null,
        xmrAddress || "",
      ],
    );
  } else {
    await sql(
      `update users set
         cake_wallet_chain = $2,
         btc_address = case when $2 = 'btc' then coalesce(btc_address, $3) else btc_address end,
         evm_address = case when $2 = 'evm' then coalesce(evm_address, $3) else evm_address end,
         xmr_address = case when $4 <> '' then $4 else xmr_address end
       where id = $1`,
      [userId, challenge.chain, challenge.address, xmrAddress || ""],
    );
  }

  await ensureCustomerWallets(userId);
  const sessionId = await createSessionForUser(userId, "cake");
  await setSessionCookie(sessionId);
  const sessionUser = await readSession();
  if (!sessionUser) return json({ error: "session_failed" }, 500);

  return json({
    ok: true,
    user: publicUser(sessionUser),
    authProvider: "cake_wallet",
  });
}
