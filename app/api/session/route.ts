import { clearSessionCookie, loginTelegram, publicUser, readSession } from "@/lib/auth";
import { grantTelegramAdmin, signOutAdmin } from "@/lib/admin-auth";
import { resolveStaff } from "@/lib/permissions";
import { botToken } from "@/lib/config";
import { json, readBody } from "@/lib/http";
import { ensureCustomerWallets } from "@/lib/wallets";

export const dynamic = "force-dynamic";

async function sessionPayload(user: Awaited<ReturnType<typeof readSession>>) {
  const resolved = await resolveStaff();
  const staff = resolved
    ? { role: resolved.role, superAdmin: resolved.superAdmin, permissions: resolved.permissions }
    : null;
  if (!user) {
    return { user: null, needsAccount: true, telegram: false, botConfigured: botToken() !== "", isAdmin: Boolean(staff), staff };
  }
  await ensureCustomerWallets(user.id);
  return {
    user: publicUser(user),
    needsAccount: false,
    telegram: Boolean(user.telegramId),
    cakeWallet: Boolean(user.cakeWalletAddress),
    authProvider: user.authProvider,
    botConfigured: botToken() !== "",
    isAdmin: Boolean(staff),
    staff,
  };
}

export async function GET() {
  return json(await sessionPayload(await readSession()));
}

export async function POST(request: Request) {
  const body = await readBody(request).catch(() => ({} as Record<string, unknown>));
  const initData = typeof body.initData === "string" ? body.initData : "";
  if (initData && botToken()) {
    const user = await loginTelegram(initData);
    if (!user) return json({ error: "invalid_init_data" }, 401);
    await grantTelegramAdmin(user);
    return json(await sessionPayload(user));
  }

  if (body.signOut === true) {
    await clearSessionCookie();
    await signOutAdmin();
    return json(await sessionPayload(null));
  }

  if (body.create === true || body.displayName !== undefined || body.handle !== undefined) {
    return json({ error: "telegram_login_required" }, 403);
  }

  const existing = await readSession();
  return json(await sessionPayload(existing));
}
