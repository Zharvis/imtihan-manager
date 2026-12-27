import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../../src/server/app.js";
import { createAuth } from "../../src/server/auth.js";
import { createTestDb } from "../helpers/test-db.js";

const origin = "http://localhost:5173";
let testDb: Awaited<ReturnType<typeof createTestDb>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  testDb = await createTestDb();
  app = createApp({ auth: createAuth(testDb.db) });
}, 30_000);

afterAll(() => testDb?.close());

function post(path: string, body: unknown, cookie = "") {
  return app.request(`${origin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, cookie },
    body: JSON.stringify(body),
  });
}

test("signs up, reads the session and creates an organization", async () => {
  const signUp = await post("/api/auth/sign-up/email", {
    name: "Ada",
    email: "ada@example.com",
    password: "correct-horse-battery",
  });
  expect(signUp.status).toBe(200);
  const cookie = signUp.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  const session = await app.request(`${origin}/api/auth/get-session`, {
    headers: { cookie },
  });
  expect(await session.json()).toMatchObject({
    user: { email: "ada@example.com" },
  });

  const org = await post(
    "/api/auth/organization/create",
    { name: "Acme", slug: "acme" },
    cookie,
  );
  expect(org.status).toBe(200);
  expect(await testDb.db.query.organization.findMany()).toMatchObject([
    { name: "Acme", slug: "acme" },
  ]);
  expect(await testDb.db.query.member.findMany()).toMatchObject([
    { role: "owner" },
  ]);
});

test("rejects a wrong password", async () => {
  const res = await post("/api/auth/sign-in/email", {
    email: "ada@example.com",
    password: "wrong-password",
  });
  expect(res.status).toBe(401);
});

test("returns JSON 404 for unknown API routes", async () => {
  const res = await app.request("/api/nope");
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: "Not found" });
});
