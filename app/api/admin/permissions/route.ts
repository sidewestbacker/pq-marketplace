import { isAdminResponse, json, readBody, requirePermission } from "@/lib/http";
import { sql } from "@/lib/db";
import { auditAdmin } from "@/lib/admin-audit";
import { isVerifiedAdminIdentity } from "@/lib/config";
import {
  PERMISSIONS,
  defaultsForRole,
  emptyPermissions,
  isStaffRole,
  loadUserAccess,
  saveUserAccess,
  type PermissionMap,
} from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requirePermission("manage_permissions");
  if (isAdminResponse(admin)) return admin;
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  const params: unknown[] = [];
  let where = "id not in ('escrow_platform', 'pqm_treasury')";
  if (q) {
    params.push(`%${q}%`);
    where += " and (display_name ilike $1 or coalesce(username, '') ilike $1 or coalesce(telegram_id, '') ilike $1 or id ilike $1)";
  }
  const rows = await sql<{ id: string; display_name: string; username: string | null; telegram_id: string | null; staff_role: string | null }>(
    `select id, display_name, username, telegram_id, staff_role from users where ${where} order by created_at desc limit 120`,
    params,
  );
  const users = [];
  for (const row of rows) {
    const access = await loadUserAccess(row.id);
    users.push({
      id: row.id,
      displayName: row.display_name,
      username: row.username,
      telegramId: row.telegram_id,
      role: access.role,
      superAdmin: access.role === "super_admin" || isVerifiedAdminIdentity(row.telegram_id),
      permissions: access.permissions,
    });
  }
  return json({ users, permissions: PERMISSIONS });
}

export async function PATCH(request: Request) {
  const admin = await requirePermission("manage_permissions");
  if (isAdminResponse(admin)) return admin;
  const body = await readBody(request).catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id || id === "escrow_platform" || id === "pqm_treasury") return json({ error: "not_found" }, 404);
  const users = await sql<{ id: string; telegram_id: string | null }>("select id, telegram_id from users where id = $1", [id]);
  const user = users[0];
  if (!user) return json({ error: "not_found" }, 404);
  if (isVerifiedAdminIdentity(user.telegram_id)) return json({ error: "super_admin_locked" }, 409);
  const role = isStaffRole(body?.role) ? body.role : "user";
  const incoming = body?.permissions && typeof body.permissions === "object" ? body.permissions as Record<string, unknown> : null;
  const base = incoming ? emptyPermissions() : defaultsForRole(role);
  const permissions: PermissionMap = { ...base };
  if (incoming) {
    for (const key of PERMISSIONS) {
      if (typeof incoming[key] === "boolean") permissions[key] = incoming[key];
    }
  }
  if (role === "user" && !incoming) {
    for (const key of PERMISSIONS) permissions[key] = false;
  }
  await saveUserAccess(id, role, permissions);
  await auditAdmin(admin.actor, "permissions_update", id, JSON.stringify({ role, permissions }));
  return json({ ok: true, role, permissions });
}
