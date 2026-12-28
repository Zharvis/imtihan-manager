import { defineConfig, devices } from "@playwright/test";
import { baseURL, serverEnv } from "./tests/e2e/config.js";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: "on-first-retry",
    actionTimeout: 10_000,
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // The production build, served by Hono as it is when deployed.
    command:
      "pnpm build && tsx tests/e2e/reset-db.ts && node dist/server/migrate.js && node dist/server/index.js",
    env: serverEnv,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
