import { defineConfig, devices } from "@playwright/test";
import { baseURL, serverEnv } from "./tests/e2e/config.js";

// `pnpm test:e2e:agent` runs only the agent bridge's test. The bridge exists only
// in development, so that run builds the client in development mode.
const agent = !!process.env.E2E_AGENT;
const build = agent
  ? "NODE_ENV=development pnpm build:client && pnpm build:server"
  : "pnpm build";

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
      testMatch: agent ? "agent.spec.ts" : "*.spec.ts",
      testIgnore: agent ? undefined : "agent.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // Served by Hono as it is when deployed.
    command: `${build} && tsx tests/e2e/reset-db.ts && node dist/server/migrate.js && node dist/server/index.js`,
    env: serverEnv,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
