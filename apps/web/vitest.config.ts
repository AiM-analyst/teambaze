import { defineConfig } from "vitest/config";

/**
 * Unit tests for apps/web pure modules (no DB, no Next runtime).
 *
 * Only files that import NO `next/*` modules belong here — route handlers
 * need a request context and are covered by live HTTP checks plus the
 * data-layer contract tests in packages/database/tests.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
  resolve: {
    alias: {
      // Mirror apps/web/tsconfig.json paths so `@teambaze/auth` resolves
      // from source without a build step.
      "@teambaze/auth": new URL("../../packages/auth/src/index.ts", import.meta.url).pathname,
      "@teambaze/database": new URL("../../packages/database/src/index.ts", import.meta.url)
        .pathname,
    },
  },
});
