import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { refreshOnchainPqm, solNativeBalance } from "@/lib/chain-balances";
import { auditAdmin } from "@/lib/admin-audit";
import { adjustPqm, participation, transferPqm, TREASURY_ID } from "@/lib/pqm";
import { adjustSats, transferSats } from "@/lib/sats-ledger";
import { sweepSolana } from "@/lib/custodial";
import { ensureCustomerWallets } from "@/lib/wallets";
import { fiatForSats, getRates } from "@/lib/rates";

export const dynamic = "force-dynamic";

type WalletRow = {
  id: string;
  display_name: string;
  username: string | null;
  telegram_id: string | null;
  lightning_address: string | null;
  lightning_pay: string | null;
  cashu_mint: string | null;
  cashu_request: string | null;
  solana_address: string | null;
  wallet_frozen: boolean;
  sats_balance: string | number;
  pqm_balance: string | number;
  pqm_solana: string | number;
};

const WALLET_SELECT = `select id, display_name, username, telegram_id, lightning_address, lightning_pay, cashu_mint, cashu_request, solana_address, wallet_frozen, sats_balance, pqm_balance, pqm_solana
     from users`;

async function loadWalletRow(id: string): Promise<WalletRow | null> {
  const rows = await sql<WalletRow>(`${WALLET_SELECT} where id = $1`, [id]);
  return rows[0] ?? null;
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

function numericBalance(value: string): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

export async function GET(request: Request) {
  const admin = await requirePermission("view_wallets");
  if (isAdminResponse(admin)) return admin;
  const refresh = new URL(request.url).searchParams.get("refresh") !== "0";
  const rows = await sql<WalletRow>(
    `${WALLET_SELECT}
     where id not in ('escrow_platform', 'pqm_treasury', 'fee_admin')
     order by created_at desc`,
  );
  const wallets = await mapPool(rows, refresh ? 4 : 8, async (original) => {
    let row = original;
    if (!row.solana_address) {
      await ensureCustomerWallets(row.id).catch(() => undefined);
      row = (await loadWalletRow(row.id)) ?? row;
    }
    let solBalance = "";
    if (refresh && row.solana_address) solBalance = await solNativeBalance(row.solana_address).catch(() => "unavailable");
    if (refresh) await refreshOnchainPqm(row.id, row.solana_address).catch(() => 0);
    const status = await participation(row.id);
    return {
      id: row.id,
      displayName: row.display_name,
      username: row.username,
      telegramId: row.telegram_id,
      beyWallet: row.lightning_address,
      lightningPay: row.lightning_pay,
      cashuMint: row.cashu_mint,
      cashuAddress: row.cashu_request,
      solanaAddress: row.solana_address,
      frozen: row.wallet_frozen,
      satsBalance: Number(row.sats_balance),
      pqmBalance: status.balance,
      pqmInternal: status.internal,
      pqmSolana: status.solana,
      tier: status.tier,
      solBalance,
    };
  });
  const rates = await getRates();
  const totals = {
    wallets: wallets.length,
    sol: wallets.reduce((sum, wallet) => sum + numericBalance(wallet.solBalance), 0),
    pqm: wallets.reduce((sum, wallet) => sum + Number(wallet.pqmBalance || 0), 0),
    sats: wallets.reduce((sum, wallet) => sum + Number(wallet.satsBalance || 0), 0),
  };
  const walletsWithFiat = wallets.map((wallet) => ({
    ...wallet,
    satsFiat: fiatForSats(Number(wallet.satsBalance || 0), rates),
  }));
  const audit = await sql<{ action: string; target: string | null; detail: string | null; created_at: string }>(
    "select action, target, detail, created_at from admin_audit order by created_at desc limit 40",
  );
  return json({
    wallets: walletsWithFiat,
    totals: { ...totals, satsFiat: fiatForSats(totals.sats, rates) },
    rates,
    audit,
  });
}

export async function POST(request: Request) {
  const admin = await requirePermission("manage_wallets");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);
  const action = typeof body.action === "string" ? body.action : "";
  const userId = typeof body.userId === "string" ? body.userId : "";
  const amount = Number(body.amount);
  try {
    if (action === "freeze" || action === "unfreeze") {
      if (!userId || userId === "escrow_platform" || userId === TREASURY_ID) return json({ error: "not_found" }, 404);
      await sql("update users set wallet_frozen = $2 where id = $1", [userId, action === "freeze"]);
      await auditAdmin(admin.actor, action, userId);
      return json({ ok: true });
    }
    if (action === "adjust_sats" || action === "adjust_pqm") {
      const delta = body.direction === "debit" ? -Math.abs(amount) : Math.abs(amount);
      if (!Number.isInteger(Math.abs(amount)) || amount <= 0) return json({ error: "invalid_amount" }, 400);
      if (action === "adjust_sats") await adjustSats(userId, delta, admin.actor, "admin_adjust", undefined, String(body.note ?? ""));
      else await adjustPqm(userId, delta, admin.actor, String(body.note ?? "admin adjust"));
      await auditAdmin(admin.actor, action, userId, String(delta));
      return json({ ok: true });
    }
    if (action === "transfer_sats" || action === "transfer_pqm") {
      const toId = typeof body.toUserId === "string" && body.toUserId ? body.toUserId : TREASURY_ID;
      if (!Number.isInteger(amount) || amount <= 0) return json({ error: "invalid_amount" }, 400);
      if (action === "transfer_sats") await transferSats(userId, toId, amount, admin.actor);
      else await transferPqm(userId, toId, amount, admin.actor);
      await auditAdmin(admin.actor, action, userId, `${amount} -> ${toId}`);
      return json({ ok: true });
    }
    if (action === "sweep_solana") {
      const destination = typeof body.destination === "string" ? body.destination.trim() : "";
      const chainAmount = typeof body.chainAmount === "string" ? body.chainAmount : String(body.chainAmount ?? "");
      const hash = await sweepSolana(userId, destination, chainAmount);
      await auditAdmin(admin.actor, action, userId, `${chainAmount} -> ${destination} ${hash}`);
      return json({ ok: true, hash });
    }
    if (action === "sweep_evm") return json({ error: "invalid_network" }, 400);
    return json({ error: "unknown_action" }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "wallet_action_failed" }, 400);
  }
}
