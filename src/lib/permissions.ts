import { isVerifiedAdminIdentity } from "./config";
import { sql } from "./db";
import { readAdmin } from "./admin-auth";
import { readSession } from "./auth";

export const PERMISSIONS = [
  "manage_escrow",
  "manage_listings",
  "manage_communities",
  "view_wallets",
  "manage_wallets",
  "manage_pqm",
  "manage_permissions",
] as const;

export type Permission = (typeof PERMISSIONS)[number];
export type StaffRole = "user" | "moderator" | "escrow_manager" | "admin" | "super_admin";

export type PermissionMap = Record<Permission, boolean>;

export type StaffContext = {
  actor: string;
  userId: string | null;
  telegramId: string | null;
  role: StaffRole;
  superAdmin: boolean;
  permissions: PermissionMap;
};

const ROLE_DEFAULTS: Record<Exclude<StaffRole, "super_admin" | "user">, PermissionMap> = {
  moderator: {
    manage_escrow: false,
    manage_listings: true,
    manage_communities: true,
    view_wallets: false,
    manage_wallets: false,
    manage_pqm: false,
    manage_permissions: false,
  },
  escrow_manager: {
    manage_escrow: true,
    manage_listings: false,
    manage_communities: false,
    view_wallets: false,
    manage_wallets: false,
    manage_pqm: false,
    manage_permissions: false,
  },
  admin: {
    manage_escrow: true,
    manage_listings: true,
    manage_communities: true,
    view_wallets: true,
    manage_wallets: true,
    manage_pqm: true,
    manage_permissions: true,
  },
};

export function emptyPermissions(): PermissionMap {
  return {
    manage_escrow: false,
    manage_listings: false,
    manage_communities: false,
    view_wallets: false,
    manage_wallets: false,
    manage_pqm: false,
    manage_permissions: false,
  };
}

export function allPermissions(): PermissionMap {
  return {
    manage_escrow: true,
    manage_listings: true,
    manage_communities: true,
    view_wallets: true,
    manage_wallets: true,
    manage_pqm: true,
    manage_permissions: true,
  };
}

export function defaultsForRole(role: StaffRole): PermissionMap {
  if (role === "super_admin" || role === "admin") return role === "super_admin" ? allPermissions() : ROLE_DEFAULTS.admin;
  if (role === "moderator") return { ...ROLE_DEFAULTS.moderator };
  if (role === "escrow_manager") return { ...ROLE_DEFAULTS.escrow_manager };
  return emptyPermissions();
}

export function isStaffRole(value: unknown): value is Exclude<StaffRole, "super_admin"> {
  return value === "user" || value === "moderator" || value === "escrow_manager" || value === "admin";
}

function hasAny(permissions: PermissionMap): boolean {
  return PERMISSIONS.some((key) => permissions[key]);
}

export async function loadUserAccess(userId: string): Promise<{ role: StaffRole; permissions: PermissionMap; telegramId: string | null }> {
  const users = await sql<{ telegram_id: string | null; staff_role: string | null }>(
    "select telegram_id, staff_role from users where id = $1",
    [userId],
  );
  const user = users[0];
  if (!user) return { role: "user", permissions: emptyPermissions(), telegramId: null };
  if (isVerifiedAdminIdentity(user.telegram_id)) {
    return { role: "super_admin", permissions: allPermissions(), telegramId: user.telegram_id };
  }
  const role = isStaffRole(user.staff_role) ? user.staff_role : "user";
  const rows = await sql<PermissionMap & { user_id: string }>(
    `select manage_escrow, manage_listings, manage_communities, view_wallets, manage_wallets, manage_pqm, manage_permissions
     from user_permissions where user_id = $1`,
    [userId],
  );
  const stored = rows[0];
  const permissions = stored
    ? {
        manage_escrow: Boolean(stored.manage_escrow),
        manage_listings: Boolean(stored.manage_listings),
        manage_communities: Boolean(stored.manage_communities),
        view_wallets: Boolean(stored.view_wallets),
        manage_wallets: Boolean(stored.manage_wallets),
        manage_pqm: Boolean(stored.manage_pqm),
        manage_permissions: Boolean(stored.manage_permissions),
      }
    : defaultsForRole(role);
  return { role, permissions, telegramId: user.telegram_id };
}

export async function resolveStaff(): Promise<StaffContext | null> {
  const admin = await readAdmin();
  if (admin) {
    return {
      actor: admin.telegramId,
      userId: null,
      telegramId: admin.telegramId,
      role: "super_admin",
      superAdmin: true,
      permissions: allPermissions(),
    };
  }
  const session = await readSession();
  if (!session) return null;
  const access = await loadUserAccess(session.id);
  if (access.role === "super_admin") {
    return {
      actor: access.telegramId ?? session.id,
      userId: session.id,
      telegramId: access.telegramId,
      role: "super_admin",
      superAdmin: true,
      permissions: allPermissions(),
    };
  }
  if (access.role === "user" && !hasAny(access.permissions)) return null;
  return {
    actor: session.id,
    userId: session.id,
    telegramId: access.telegramId,
    role: access.role,
    superAdmin: false,
    permissions: access.permissions,
  };
}

export function staffCan(staff: StaffContext, permission: Permission | "any" | "super"): boolean {
  if (staff.superAdmin) return true;
  if (permission === "super") return false;
  if (permission === "any") return hasAny(staff.permissions) || staff.role !== "user";
  return Boolean(staff.permissions[permission]);
}

export async function saveUserAccess(userId: string, role: Exclude<StaffRole, "super_admin">, permissions: PermissionMap): Promise<void> {
  await sql("update users set staff_role = $2 where id = $1", [userId, role]);
  await sql(
    `insert into user_permissions (
      user_id, manage_escrow, manage_listings, manage_communities, view_wallets, manage_wallets, manage_pqm, manage_permissions, updated_at
    ) values ($1,$2,$3,$4,$5,$6,$7,$8, now())
    on conflict (user_id) do update set
      manage_escrow = excluded.manage_escrow,
      manage_listings = excluded.manage_listings,
      manage_communities = excluded.manage_communities,
      view_wallets = excluded.view_wallets,
      manage_wallets = excluded.manage_wallets,
      manage_pqm = excluded.manage_pqm,
      manage_permissions = excluded.manage_permissions,
      updated_at = now()`,
    [
      userId,
      permissions.manage_escrow,
      permissions.manage_listings,
      permissions.manage_communities,
      permissions.view_wallets,
      permissions.manage_wallets,
      permissions.manage_pqm,
      permissions.manage_permissions,
    ],
  );
}
