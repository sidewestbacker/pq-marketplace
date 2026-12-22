import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { json, readBody } from "@/lib/http";
import { readAdmin, signOutAdmin, verifyAdminOtp, verifyAdminToken } from "@/lib/admin-auth";
import { adminAccessToken, botToken } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await readAdmin();
  return json({
    isAdmin: Boolean(admin),
    method: admin?.method ?? null,
    botConfigured: botToken() !== "",
    tokenConfigured: adminAccessToken() !== "",
  });
}

export async function POST(request: Request) {
  const body = await readBody(request).catch(() => null);
  if (!body) return json({ error: "invalid_body" }, 400);
  if (body.action === "sign_out") {
    await signOutAdmin();
    return json({ ok: true, isAdmin: false });
  }
  if (!(await allowRateDb(`admin-login:${clientKey(request)}`, 5, 15 * 60_000))) return json({ error: "rate_limited" }, 429);
  if (body.action === "request_otp") {
    return json({ error: "otp_telegram_only" }, 403);
  }
  if (body.action === "verify_otp") {
    if (!(await allowRateDb(`admin-otp-verify:${clientKey(request)}`, 5, 15 * 60_000))) return json({ error: "rate_limited" }, 429);
    const admin = await verifyAdminOtp(typeof body.code === "string" ? body.code : "");
    if (!admin) return json({ error: "invalid_code" }, 401);
    return json({ ok: true, isAdmin: true, method: admin.method });
  }
  if (body.action === "token") {
    if (!adminAccessToken()) return json({ error: "token_not_configured" }, 503);
    if (!(await allowRateDb("admin-token-global", 8, 60 * 60_000))) return json({ error: "rate_limited" }, 429);
    if (!(await allowRateDb(`admin-token:${clientKey(request)}`, 5, 15 * 60_000))) return json({ error: "rate_limited" }, 429);
    const admin = await verifyAdminToken(typeof body.token === "string" ? body.token : "");
    if (!admin) return json({ error: "invalid_token" }, 401);
    return json({ ok: true, isAdmin: true, method: admin.method });
  }
  return json({ error: "unknown_action" }, 400);
}
