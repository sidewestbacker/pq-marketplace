import { readSession, type SessionUser } from "./auth";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export async function requireUser(): Promise<SessionUser | Response> {
  const existing = await readSession();
  if (existing) {
    const { sql } = await import("./db");
    const rows = await sql<{ banned: boolean }>("select banned from users where id = $1", [existing.id]);
    if (rows[0]?.banned) return json({ error: "account_banned" }, 403);
    return existing;
  }
  return json({ error: "account_required" }, 401);
}

export async function requireAdmin(): Promise<import("./permissions").StaffContext | Response> {
  return requirePermission("any");
}

export async function requirePermission(permission: import("./permissions").Permission | "any" | "super"): Promise<import("./permissions").StaffContext | Response> {
  const { resolveStaff, staffCan } = await import("./permissions");
  const staff = await resolveStaff();
  if (!staff) return json({ error: "admin_required" }, 403);
  if (!staffCan(staff, permission)) return json({ error: "forbidden" }, 403);
  return staff;
}

export function isAdminResponse(value: import("./permissions").StaffContext | Response): value is Response {
  return value instanceof Response;
}

export function isResponse(value: SessionUser | Response): value is Response {
  return value instanceof Response;
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 500_000) throw new Error("payload too large");
  if (!text) return {};
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid json");
  return parsed as Record<string, unknown>;
}

export function safeAppUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (url.protocol === "http:" && url.hostname !== "127.0.0.1" && url.hostname !== "localhost") return null;
    return url.origin;
  } catch {
    return null;
  }
}
