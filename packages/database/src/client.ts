import dotenv from "dotenv";
import path from "node:path";

dotenv.config({
  path: path.resolve(process.cwd(), "../../.env"),
});
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.js";

/**
 * Central PostgreSQL connection for TeamBaze.
 *
 * SERVER-SIDE ONLY. Never import this module from browser/client components.
 * DATABASE_URL must never carry a NEXT_PUBLIC_ prefix.
 *
 * Connection reuse: the module holds a single lazily-created `postgres`
 * client per process. Next.js dev hot-reload is handled via a global cache
 * so we do not open a new pool on every request.
 *
 * Production pooling: `postgres` defaults (max ~10) suit a single VPS /
 * serverless-light deployment. For heavier production use, put PgBouncer
 * in transaction mode in front of Postgres and keep PREPARE disabled
 * (see options below) — documented in docs/DATABASE.md.
 */

declare global {
  // eslint-disable-next-line no-var
  var __teambazeDb: PostgresJsDatabase<typeof schema> | undefined;
  // eslint-disable-next-line no-var
  var __teambazeSql: ReturnType<typeof postgres> | undefined;
}

function getConnectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and fill it in. " +
        "See docs/DATABASE-SETUP.md.",
    );
  }
  if (!url.startsWith("postgres")) {
    throw new Error(
      "DATABASE_URL must be a postgresql:// connection string.",
    );
  }
  return url;
}

/**
 * Create (or reuse) the shared query client.
 * Safe to call from any server-side code path; returns the same instance.
 */
export function getDb(): PostgresJsDatabase<typeof schema> {
  if (globalThis.__teambazeDb) return globalThis.__teambazeDb;

  const sql =
    globalThis.__teambazeSql ??
    postgres(getConnectionString(), {
      // PgBouncer-compatible: no prepared statements held across checkouts.
      prepare: false,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idle_timeout: Number(process.env.DB_POOL_IDLE_TIMEOUT ?? 20),
      connect_timeout: Number(process.env.DB_CONNECT_TIMEOUT ?? 10),
      onnotice: () => {
        /* ignore Postgres notices in app logs */
      },
    });

  globalThis.__teambazeSql = sql;
  globalThis.__teambazeDb = drizzle(sql, { schema });
  return globalThis.__teambazeDb;
}

/**
 * Convenience singleton for server modules that import once at startup.
 * Access lazily so importing the module without DATABASE_URL set
 * (e.g. during `next build` lint phase) does not throw.
 */
export const db: PostgresJsDatabase<typeof schema> = new Proxy(
  {} as PostgresJsDatabase<typeof schema>,
  {
    get(_target, prop, receiver) {
      return Reflect.get(getDb(), prop, receiver);
    },
  },
) as PostgresJsDatabase<typeof schema>;

/** Close the shared connection (tests, scripts, graceful shutdown). */
export async function closeDb(): Promise<void> {
  if (globalThis.__teambazeSql) {
    await globalThis.__teambazeSql.end({ timeout: 5 });
    globalThis.__teambazeSql = undefined;
    globalThis.__teambazeDb = undefined;
  }
}

/** Lightweight connectivity probe used by `db:check` and health routes. */
export async function checkConnection(): Promise<{ ok: true; version: string }> {
  const sql = globalThis.__teambazeSql ?? postgres(getConnectionString(), { prepare: false, max: 1 });
  const rows = await sql`select version() as version`;
  if (!globalThis.__teambazeSql) await sql.end({ timeout: 5 });
  const version = (rows[0] as { version: string }).version;
  return { ok: true, version };
}

export type Db = PostgresJsDatabase<typeof schema>;
