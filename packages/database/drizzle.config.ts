import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit configuration.
 * - `db:generate` reads ./src/schema and writes SQL to ./drizzle (no DB needed).
 * - `db:migrate` / `db:studio` read DATABASE_URL from the environment.
 */
export default defineConfig({
 schema: "./src/schema/index.ts",
 out: "./drizzle",
 dialect: "postgresql",
 dbCredentials: {
 url: process.env.DATABASE_URL ?? "",
 },
});
