import dotenv from "dotenv";
import path from "node:path";

dotenv.config({
  path: path.resolve(process.cwd(), ".env"),
});
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { getDb } from "./client.js";

/**
 * Apply pending migrations from ./drizzle to DATABASE_URL.
 * Usage: npm run db:migrate --workspace=@teambaze/database
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const sql = postgres(url, { max: 1, prepare: false });
  const db = getDb();
  console.log("Applying migrations...");
  await migrate(db as never, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  console.log("Migrations complete.");
  await sql.end({ timeout: 5 });
  await import("./client.js").then((m) => m.closeDb());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
