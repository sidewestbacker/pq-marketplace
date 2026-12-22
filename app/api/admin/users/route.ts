import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requirePermission("manage_permissions");
  if (isAdminResponse(admin)) return admin;
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  const params: unknown[] = [];
  let where = "id <> 'escrow_platform'";
  if (q) {
    params.push(`%${q}%`);
    where += " and (display_name ilike $1 or coalesce(username, '') ilike $1 or coalesce(telegram_id, '') ilike $1)";
  }
  const rows = await sql<{
    id: string;
    telegram_id: string | null;
    username: string | null;
    display_name: string;
    solana_address: string | null;
    preferred_network: string;
    banned: boolean;
    verified: boolean;
    created_at: string;
  }>(
    `select id, telegram_id, username, display_name, solana_address, preferred_network, banned, verified, created_at
     from users where ${where}
     order by created_at desc limit 80`,
    params,
  );
  return json({
    users: rows.map((row) => ({
      id: row.id,
      telegramId: row.telegram_id,
      username: row.username,
      displayName: row.display_name,
      solanaAddress: row.solana_address,
      preferredNetwork: row.preferred_network,
      banned: row.banned,
      verified: row.verified,
      createdAt: row.created_at,
    })),
  });
}

export async function PATCH(request: Request) {
  const admin = await requirePermission("super");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id || id === "escrow_platform") return json({ error: "not_found" }, 404);
  if (typeof body?.banned === "boolean") {
    await sql("update users set banned = $2 where id = $1", [id, body.banned]);
    if (body.banned) await sql("delete from sessions where user_id = $1", [id]);
  }
  if (typeof body?.verified === "boolean") {
    await sql("update users set verified = $2 where id = $1", [id, body.verified]);
  }
  return json({ ok: true });
}
