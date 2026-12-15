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
 * Reuse the normal Node.js pool across requests. Cloudflare Workers keep
 * sockets scoped to a request, with Hyperdrive pooling origin connections.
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

type WorkerContext = { env: { HYPERDRIVE?: { connectionString: string } } };
const workerConnections = new WeakMap<WorkerContext, PostgresJsDatabase<typeof schema>>();

/**
 * Create (or reuse) the shared query client.
 * Safe to call from any server-side code path; returns the same instance.
 */
export function getDb(): PostgresJsDatabase<typeof schema> {
  // OpenNext exposes its request-local context through this symbol.
  const workerContext = Reflect.get(globalThis, Symbol.for("__cloudflare-context__")) as
    | WorkerContext
    | undefined;
  if (workerContext) {
    const existing = workerConnections.get(workerContext);
    if (existing) return existing;

    const connectionString = workerContext.env.HYPERDRIVE?.connectionString ?? getConnectionString();
    const sql = postgres(connectionString, {
      prepare: false,
      fetch_types: false,
      max: Number(process.env.DB_POOL_MAX ?? 5),
      connect_timeout: Number(process.env.DB_CONNECT_TIMEOUT ?? 10),
    });
    const workerDb = drizzle(sql, { schema });
    workerConnections.set(workerContext, workerDb);
    return workerDb;
  }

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
