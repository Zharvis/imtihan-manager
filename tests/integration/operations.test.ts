import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createTestApp, type TestApp } from "../helpers/test-db.js";

let app: TestApp;
beforeEach(async () => {
  app = await createTestApp();
}, 30_000);
afterEach(async () => {
  vi.restoreAllMocks();
  await app.close().catch(() => {});
});

test("ready follows the database, and health doesn't", async () => {
  expect((await app.request("GET", "/api/ready")).status).toBe(200);
  await app.close();
  expect((await app.request("GET", "/api/ready")).status).toBe(503);
  expect((await app.request("GET", "/api/health")).status).toBe(200);
});

test("no other site can frame the app or add scripts to it", async () => {
  const { headers } = await app.request("GET", "/api/health");
  expect(headers.get("x-frame-options")).toBe("DENY");
  expect(headers.get("x-content-type-options")).toBe("nosniff");
  const policy = headers.get("content-security-policy");
  expect(policy).toContain("default-src 'self'");
  expect(policy).toContain("frame-ancestors 'none'");
});
