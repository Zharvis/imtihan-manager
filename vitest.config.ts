import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/{unit,integration}/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**"],
    // Set here so tests never use the values in .env. The database is PGlite.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgres://unused:unused@127.0.0.1:1/unused",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
      BETTER_AUTH_URL: "http://localhost:5173",
      GOOGLE_CLIENT_ID: "test-client-id",
      GOOGLE_CLIENT_SECRET: "test-client-secret",
    },
  },
});
