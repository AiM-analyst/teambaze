/**
 * Safety gate: database tests use TRUNCATE. Refuse to run unless
 * DATABASE_URL explicitly targets a *_test database.
 */
const url = process.env.DATABASE_URL ?? "";
const dbName = url.split("/").pop()?.split("?")[0] ?? "";

if (!/_test$/.test(dbName)) {
  throw new Error(
    `Refusing to run database tests against non-test database "${dbName || "(unset)"}". ` +
      `Set DATABASE_URL to a throwaway database ending in _test (e.g. teambaze_test).`,
  );
}
