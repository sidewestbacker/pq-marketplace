import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { auditAdmin } from "@/lib/admin-audit";
import {
  burnPqm,
  configuredSolanaMint,
  founderFeePercent,
  grantPqm,
  mintPqm,
  pqmTiers,
  QUALIFY_MIN,
  setPqmSetting,
  transferPqm,
  TREASURY_ID,
} from "@/lib/pqm";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requirePermission("manage_pqm");
  if (isAdminResponse(admin)) return admin;
  const treasury = await sql<{ pqm_balance: string | number }>("select pqm_balance from users where id = $1", [TREASURY_ID]);
  const ledger = await sql<{ user_id: string; delta: string | number; kind: string; created_at: string }>(
    "select user_id, delta, kind, created_at from pqm_ledger order by created_at desc limit 40",
  );
  return json({
    treasury: Number(treasury[0]?.pqm_balance ?? 0),
    tiers: await pqmTiers(),
    founderFeePercent: await founderFeePercent(),
    spl: await configuredSolanaMint(),
    solanaMint: await configuredSolanaMint(),
    ledger: ledger.map((row) => ({ userId: row.user_id, delta: Number(row.delta), kind: row.kind, createdAt: row.created_at })),
  });
}

export async function POST(request: Request) {
  const admin = await requirePermission("manage_pqm");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);
  const action = typeof body.action === "string" ? body.action : "";
  const amount = Number(body.amount);
  try {
    if (action === "mint") {
      if (!Number.isInteger(amount) || amount <= 0) return json({ error: "invalid_amount" }, 400);
      await mintPqm(amount, admin.actor);
    } else if (action === "burn") {
      if (!Number.isInteger(amount) || amount <= 0) return json({ error: "invalid_amount" }, 400);
      await burnPqm(amount, admin.actor);
    } else if (action === "grant") {
      const userId = typeof body.userId === "string" ? body.userId : "";
      if (!Number.isInteger(amount) || amount <= 0 || !userId) return json({ error: "invalid_amount" }, 400);
      await grantPqm(userId, amount, admin.actor);
    } else if (action === "transfer") {
      const fromId = typeof body.fromUserId === "string" ? body.fromUserId : TREASURY_ID;
      const toId = typeof body.toUserId === "string" ? body.toUserId : "";
      if (!Number.isInteger(amount) || amount <= 0 || !toId) return json({ error: "invalid_amount" }, 400);
      await transferPqm(fromId, toId, amount, admin.actor);
    } else if (action === "settings") {
      const solanaMint = typeof body.solanaMint === "string" ? body.solanaMint.trim() : typeof body.spl === "string" ? body.spl.trim() : null;
      if (solanaMint !== null) {
        if (solanaMint && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(solanaMint)) return json({ error: "invalid_solana_mint" }, 400);
        await setPqmSetting("solana_mint", solanaMint);
        await setPqmSetting("spl", solanaMint);
      }
      if (body.founderFeePercent !== undefined) await setPqmSetting("founder_fee_percent", String(Number(body.founderFeePercent)));
      if (Array.isArray(body.tiers)) {
        const tiers = body.tiers
          .filter((tier): tier is { id: string; min: number } => Boolean(tier) && typeof tier === "object" && typeof (tier as { id?: unknown }).id === "string" && Number.isFinite(Number((tier as { min?: unknown }).min)))
          .map((tier) => ({ id: tier.id, min: Math.max(0, Math.round(Number(tier.min))) }));
        if (tiers.length) {
          const founder = tiers.find((tier) => tier.id === "founder");
          if (founder) founder.min = Math.max(QUALIFY_MIN, founder.min);
          await setPqmSetting("tiers", JSON.stringify(tiers));
        }
      }
    } else {
      return json({ error: "unknown_action" }, 400);
    }
    await auditAdmin(admin.actor, `token_${action}`, typeof body.userId === "string" ? body.userId : TREASURY_ID, String(amount || ""));
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "token_action_failed" }, 400);
  }
}
