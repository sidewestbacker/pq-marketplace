import { randomBytes } from "node:crypto";
import { json, readBody } from "@/lib/http";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { isCakeAuthChain, normalizeCakeAddress } from "@/lib/cake-auth";

export const dynamic = "force-dynamic";

const CHALLENGE_TTL_MS = 10 * 60_000;

export async function POST(request: Request) {
  if (!(await allowRateDb(`cake-challenge:${clientKey(request)}`, 20, 60_000))) {
    return json({ error: "rate_limited" }, 429);
  }
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);
  const chain = body.chain;
  if (!isCakeAuthChain(chain)) return json({ error: "invalid_chain" }, 400);
  const normalized = normalizeCakeAddress(chain, typeof body.address === "string" ? body.address : "");
  if ("error" in normalized) return json({ error: normalized.error }, 400);

  const id = newId("cake");
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  const message = [
    "POST QUANTUM MARKETPLACE — Cake Wallet Sign-In",
    "Domain: pq-marketplace.netlify.app",
    `Chain: ${chain.toUpperCase()}`,
    `Address: ${normalized.address}`,
    `Nonce: ${nonce}`,
    `Expires: ${expiresAt}`,
  ].join("\n");

  await sql(
    `insert into cake_auth_challenges (id, nonce, chain, address, message, used, expires_at)
     values ($1, $2, $3, $4, $5, false, $6)`,
    [id, nonce, chain, normalized.address, message, expiresAt],
  );

  return json({
    challengeId: id,
    chain,
    address: normalized.address,
    message,
    expiresAt,
  });
}
