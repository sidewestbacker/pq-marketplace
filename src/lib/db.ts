import { AsyncLocalStorage } from "node:async_hooks";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = (
  process.env.DATABASE_URL ||
  process.env.NETLIFY_DB_URL ||
  process.env.NETLIFY_DATABASE_URL ||
  ""
).trim();
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };

type QueryResult<T> = { rows: T[]; rowCount: number };
type QueryFn = <T>(text: string, params?: unknown[]) => Promise<QueryResult<T>>;

const txStore = new AsyncLocalStorage<QueryFn>();

function pool(): pg.Pool {
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return cache.dbPool;
}

async function localDb(): Promise<PGlite> {
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return cache.dbLocal;
}

function countResult<T>(rows: T[], rowCount: number | null | undefined, affectedRows?: number): QueryResult<T> {
  return { rows, rowCount: affectedRows ?? rowCount ?? rows.length };
}

async function queryDirect<T>(text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (databaseUrl !== "") {
    const result = await pool().query(text, params);
    return countResult(result.rows as T[], result.rowCount);
  }
  const result = await (await localDb()).query<T>(text, params);
  const counted = result as { rows: T[]; affectedRows?: number; rowCount?: number };
  return countResult(counted.rows, counted.rowCount, counted.affectedRows);
}

export async function sqlResult<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  const tx = txStore.getStore();
  if (tx) return tx<T>(text, params);
  return queryDirect<T>(text, params);
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await sqlResult<T>(text, params)).rows;
}

export async function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (txStore.getStore()) return fn();
  if (databaseUrl !== "") {
    const client = await pool().connect();
    const query: QueryFn = async (text, params = []) => {
      const result = await client.query(text, params);
      return countResult(result.rows, result.rowCount);
    };
    try {
      await client.query("BEGIN");
      const result = await txStore.run(query, fn);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  const db = await localDb();
  return db.transaction(async (tx) => {
    const query: QueryFn = async <T>(text: string, params: unknown[] = []) => {
      const result = await tx.query<T>(text, params);
      const counted = result as { rows: T[]; affectedRows?: number; rowCount?: number };
      return countResult(counted.rows, counted.rowCount, counted.affectedRows);
    };
    return txStore.run(query, fn);
  });
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
