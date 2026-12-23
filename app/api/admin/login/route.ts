import { allowRateDb, clientKey } from "@/lib/rate-limit";
import { json, PayloadTooLargeError, readBody } from "@/lib/http";
import { readAdmin, signOutAdmin, verifyAdminOtp } from "@/lib/admin-auth";
import { botToken } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await readAdmin();
  return json({
    isAdmin: Boolean(admin),
    method: admin?.method ?? null,
    botConfigured: botToken() !== "",
  });
}

export async function POST(request: Request) {
  // Reject any attempt to use legacy shared static admin tokens via headers
  if (request.headers.get("x-admin-token") || request.headers.get("authorization")) {
    return json({ error: "shared_token_disabled" }, 403);
  }
  let body: Record<string, unknown>;
  try {
    body = await readBody(request, 8 * 1024);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return json({ error: "payload_too_large" }, 413);
    return json({ error: "invalid_body" }, 400);
  }
  if (body.action === "sign_out") {
    await signOutAdmin();
    return json({ ok: true, isAdmin: false });
  }
  if (body.action === "token") {
    return json({ error: "shared_token_disabled" }, 403);
  }
  if (!(await allowRateDb(`admin-login:${clientKey(request)}`, 5, 15 * 60_000))) return json({ error: "rate_limited" }, 429);
  if (body.action === "request_otp") {
    return json({ error: "otp_telegram_only" }, 403);
  }
  if (body.action === "verify_otp") {
    if (!(await allowRateDb(`admin-otp-verify:${clientKey(request)}`, 5, 15 * 60_000))) return json({ error: "rate_limited" }, 429);
    const rawCode = typeof body.code === "string" ? body.code : typeof body.token === "string" ? body.token : "";
    const admin = await verifyAdminOtp(rawCode);
    if (!admin) return json({ error: "invalid_code" }, 401);
    return json({ ok: true, isAdmin: true, method: admin.method });
  }
  return json({ error: "unknown_action" }, 400);
}
