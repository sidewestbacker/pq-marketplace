import { sql } from "./db";
import { newId } from "./ids";

export const TREASURY_ID = "pqm_treasury";
export const QUALIFY_MIN = 100_000;
export const PQM_TOTAL_SQL = "(coalesce(pqm_balance, 0) + coalesce(pqm_solana, 0))";

export type TierId = "standard" | "founder" | "council" | "sovereign";
export type Tier = { id: TierId; min: number };

const DEFAULT_TIERS: Tier[] = [
  { id: "standard", min: 0 },
  { id: "founder", min: QUALIFY_MIN },
  { id: "council", min: 500_000 },
  { id: "sovereign", min: 1_000_000 },
];

function normalizeTierId(id: string): TierId | null {
  if (id === "member" || id === "trader" || id === "standard") return "standard";
  if (id === "founder" || id === "council" || id === "sovereign") return id;
  return null;
}

export async function pqmSetting(key: string): Promise<string> {
  const rows = await sql<{ value: string }>("select value from pqm_settings where key = $1", [key]);
  return rows[0]?.value ?? "";
}

export async function setPqmSetting(key: string, value: string): Promise<void> {
  await sql(
    `insert into pqm_settings (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, value],
  );
}

export async function pqmTiers(): Promise<Tier[]> {
  try {
    const parsed = JSON.parse(await pqmSetting("tiers")) as Array<{ id?: string; min?: number }>;
    const clean = parsed
      .map((tier) => {
        const id = typeof tier?.id === "string" ? normalizeTierId(tier.id) : null;
        const min = Number(tier?.min);
        return id && Number.isFinite(min) ? { id, min: Math.max(0, Math.round(min)) } : null;
      })
      .filter((tier): tier is Tier => Boolean(tier))
      .sort((a, b) => a.min - b.min);
    const byId = new Map(clean.map((tier) => [tier.id, tier]));
    return DEFAULT_TIERS.map((fallback) => {
      const current = byId.get(fallback.id) ?? fallback;
      if (fallback.id === "standard") return { id: "standard", min: 0 };
      if (fallback.id === "founder") return { id: "founder", min: Math.max(QUALIFY_MIN, current.min) };
      return current;
    });
  } catch {
    return DEFAULT_TIERS;
  }
}

export function tierFor(balance: number, tiers: Tier[]): Tier {
  let current = tiers[0] ?? DEFAULT_TIERS[0];
  for (const tier of tiers) if (balance >= tier.min) current = tier;
  return current;
}

export function nextTier(balance: number, tiers: Tier[]): Tier | null {
  return tiers.find((tier) => tier.min > balance) ?? null;
}

export async function pqmBreakdown(userId: string) {
  const rows = await sql<{
    pqm_balance: string | number;
    pqm_solana: string | number;
  }>("select pqm_balance, pqm_solana from users where id = $1", [userId]);
  const internal = Number(rows[0]?.pqm_balance ?? 0);
  const solana = Number(rows[0]?.pqm_solana ?? 0);
  return { internal, solana, balance: internal + solana };
}

export async function effectivePqm(userId: string): Promise<number> {
  return (await pqmBreakdown(userId)).balance;
}

export async function participation(userId: string) {
  const parts = await pqmBreakdown(userId);
  const tiers = await pqmTiers();
  const tier = tierFor(parts.balance, tiers);
  const upcoming = nextTier(parts.balance, tiers);
  const founderMin = tiers.find((item) => item.id === "founder")?.min ?? QUALIFY_MIN;
  return {
    ...parts,
    tier: tier.id,
    nextTier: upcoming?.id ?? null,
    nextMin: upcoming?.min ?? null,
    founderMin,
    qualified: parts.balance >= founderMin,
    remaining: Math.max(0, founderMin - parts.balance),
    progress: Math.min(100, Math.round((parts.balance / founderMin) * 100)),
  };
}

async function applyDelta(userId: string, delta: number, kind: string, actor: string, counterparty?: string, note?: string) {
  if (!Number.isInteger(delta) || delta === 0) throw new Error("invalid_amount");
  const rows = await sql<{ pqm_balance: string | number }>("select pqm_balance from users where id = $1", [userId]);
  if (!rows[0]) throw new Error("not_found");
  const next = Number(rows[0].pqm_balance) + delta;
  if (next < 0) throw new Error("insufficient_pqm");
  await sql("update users set pqm_balance = $2 where id = $1", [userId, next]);
  await sql(
    `insert into pqm_ledger (id, user_id, delta, balance_after, kind, counterparty, note, actor)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [newId("pqm"), userId, delta, next, kind, counterparty ?? null, note ?? null, actor],
  );
  return next;
}

export async function mintPqm(amount: number, actor: string) {
  return applyDelta(TREASURY_ID, amount, "mint", actor, undefined, "Treasury mint");
}

export async function burnPqm(amount: number, actor: string) {
  return applyDelta(TREASURY_ID, -amount, "burn", actor, undefined, "Treasury burn");
}

export async function grantPqm(userId: string, amount: number, actor: string) {
  if (userId === TREASURY_ID) throw new Error("invalid_user");
  await applyDelta(TREASURY_ID, -amount, "grant", actor, userId, "Grant from treasury");
  return applyDelta(userId, amount, "grant", actor, TREASURY_ID, "Grant from treasury");
}

export async function transferPqm(fromId: string, toId: string, amount: number, actor: string) {
  if (fromId === toId) throw new Error("invalid_user");
  await applyDelta(fromId, -amount, "transfer", actor, toId);
  return applyDelta(toId, amount, "transfer", actor, fromId);
}

export async function adjustPqm(userId: string, delta: number, actor: string, note: string) {
  return applyDelta(userId, delta, "admin_adjust", actor, undefined, note);
}

export async function founderFeePercent(): Promise<number> {
  const raw = Number(await pqmSetting("founder_fee_percent"));
  if (!Number.isFinite(raw) || raw < 0 || raw > 50) return 5;
  return Math.round(raw);
}

export async function feePercentForSeller(sellerId: string, basePercent: number): Promise<number> {
  const status = await participation(sellerId);
  if (status.qualified) return Math.min(basePercent, await founderFeePercent());
  return basePercent;
}

export async function configuredSolanaMint(): Promise<string> {
  return (await pqmSetting("solana_mint")) || (await pqmSetting("spl")) || process.env.PQM_SOLANA_MINT?.trim() || "";
}

export function isQualifiedTier(tier: string): boolean {
  return tier === "founder" || tier === "council" || tier === "sovereign";
}
