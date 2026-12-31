import { defineConfig, devices } from "@playwright/test";
import {
  agent,
  baseURL,
  distDir,
  serverEnv,
  storageState,
  suite,
} from "./tests/e2e/config.js";

// `pnpm test:e2e:agent` runs only the agent bridge's test. The bridge exists only
// in development, so that run builds the client in development mode.
const build = agent
  ? "NODE_ENV=development pnpm build:client && pnpm build:server"
  : "pnpm build";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: `test-results/${suite}`,
  forbidOnly: !!process.env.CI,
  // A retry records a trace. A test that needed one still fails the run.
  retries: process.env.CI ? 2 : 0,
  failOnFlakyTests: !!process.env.CI,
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
        storageState,
      },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // Served by Hono as it is when deployed.
    command: `${build} && tsx tests/e2e/reset-db.ts && node ${distDir}/server/migrate.js && node ${distDir}/server/index.js`,
    env: serverEnv,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
