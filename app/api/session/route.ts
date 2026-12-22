import { clearSessionCookie, loginTelegram, publicUser, readSession } from "@/lib/auth";
import { grantTelegramAdmin, readAdmin, signOutAdmin } from "@/lib/admin-auth";
import { botToken } from "@/lib/config";
import { json, readBody } from "@/lib/http";
import { ensureCustomerWallets } from "@/lib/wallets";

export const dynamic = "force-dynamic";

async function sessionPayload(user: Awaited<ReturnType<typeof readSession>>) {
  const admin = await readAdmin();
  if (!user) {
    return { user: null, needsAccount: true, telegram: false, botConfigured: botToken() !== "", isAdmin: Boolean(admin) };
  }
  await ensureCustomerWallets(user.id);
  return {
    user: publicUser(user),
    needsAccount: false,
    telegram: true,
    botConfigured: botToken() !== "",
    isAdmin: Boolean(admin),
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
