type Bucket = { count: number; resetAt: number };

const buckets = globalThis as unknown as { pqRate?: Map<string, Bucket> };

export function allowRate(key: string, limit: number, windowMs: number): boolean {
  buckets.pqRate ??= new Map();
  const now = Date.now();
  const current = buckets.pqRate.get(key);
  if (!current || current.resetAt <= now) {
    buckets.pqRate.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export async function allowRateDb(key: string, limit: number, windowMs: number): Promise<boolean> {
  const { sql } = await import("./db");
  const resetAt = new Date(Date.now() + windowMs).toISOString();
  const rows = await sql<{ count: number }>(
    `insert into rate_limits (key, count, reset_at)
     values ($1, 1, $2)
     on conflict (key) do update set
       count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at <= now() then excluded.reset_at else rate_limits.reset_at end
     returning count`,
    [key.slice(0, 200), resetAt],
  );
  return Number(rows[0]?.count ?? limit + 1) <= limit;
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}
