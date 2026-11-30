import { checkConnection, closeDb } from "./client.js";

/** Verify DATABASE_URL connectivity. Usage: npm run db:check --workspace=@teambaze/database */
async function main(): Promise<void> {
  try {
    const { version } = await checkConnection();
    console.log("Database connection OK.");
    console.log(version.split("\n")[0]);
  } finally {
    await closeDb();
  }
}

main().catch((err) => {
  console.error("Database connection FAILED:", (err as Error).message);
  process.exit(1);
});
