import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { items, member } from "../../src/server/db/schema.js";
import { createTestApp, type TestApp } from "../helpers/test-db.js";

let app: TestApp;
let userA: Awaited<ReturnType<TestApp["createOrgWithOwner"]>>;
let userB: Awaited<ReturnType<TestApp["createOrgWithOwner"]>>;

beforeAll(async () => {
  app = await createTestApp();
  userA = await app.createOrgWithOwner("One");
  userB = await app.createOrgWithOwner("Two");
}, 30_000);

afterAll(() => app?.close());

async function createItem(cookie: string, body: object) {
  const res = await app.request("POST", "/api/items", { cookie, body });
  expect(res.status).toBe(201);
  return res.json();
}

async function listTitles(cookie: string, query = "") {
  const res = await app.request("GET", `/api/items${query}`, { cookie });
  expect(res.status).toBe(200);
  return ((await res.json()) as { title: string }[]).map((item) => item.title);
}

test("creates, reads, filters, updates and deletes an item", async () => {
  const { cookie } = await app.createOrgWithOwner("Crud");
  const item = await createItem(cookie, { title: "  Write docs  " });
  expect(item).toMatchObject({ title: "Write docs", status: "todo" });
  await createItem(cookie, { title: "Shipped", status: "done" });

  expect(await listTitles(cookie)).toEqual(["Shipped", "Write docs"]);
  expect(await listTitles(cookie, "?status=done")).toEqual(["Shipped"]);

  const path = `/api/items/${item.id}`;
  const updated = await app.request("PATCH", path, {
    cookie,
    body: { status: "in_progress" },
  });
  expect(await updated.json()).toMatchObject({
    title: "Write docs",
    status: "in_progress",
  });

  expect((await app.request("DELETE", path, { cookie })).status).toBe(200);
  expect((await app.request("GET", path, { cookie })).status).toBe(404);
});

test("rejects invalid input", async () => {
  const { cookie } = userA;
  const item = await createItem(cookie, { title: "Valid" });
  const cases: [string, string, unknown?][] = [
    ["POST", "/api/items", { title: "   " }],
    ["POST", "/api/items", { title: "Bad status", status: "nope" }],
    ["PATCH", `/api/items/${item.id}`, {}],
    ["GET", "/api/items/not-a-uuid"],
    ["GET", "/api/items?status=nope"],
  ];
  for (const [method, path, body] of cases) {
    const res = await app.request(method, path, { cookie, body });
    expect(res.status, `${method} ${path}`).toBe(400);
  }
});

test("requires a session on every item route", async () => {
  const path = `/api/items/${randomUUID()}`;
  for (const [method, url, body] of [
    ["GET", "/api/items"],
    ["POST", "/api/items", { title: "x" }],
    ["GET", path],
    ["PATCH", path, { title: "x" }],
    ["DELETE", path],
  ] as [string, string, unknown?][]) {
    const res = await app.request(method, url, { body });
    expect(res.status, `${method} ${url}`).toBe(401);
  }
});

test("user A in org 1 can't read or change org 2's items", async () => {
  const secret = await createItem(userB.cookie, { title: "Org 2 secret" });
  const path = `/api/items/${secret.id}`;
  const { cookie } = userA;

  expect(await listTitles(cookie)).not.toContain("Org 2 secret");
  for (const [method, body] of [
    ["GET"],
    ["PATCH", { title: "Hijacked" }],
    ["DELETE"],
  ] as [string, unknown?][]) {
    const res = await app.request(method, path, { cookie, body });
    expect(res.status, method).toBe(404);
  }

  const unchanged = await app.request("GET", path, { cookie: userB.cookie });
  expect(await unchanged.json()).toMatchObject({ title: "Org 2 secret" });
});

test("ignores an organizationId sent by the client", async () => {
  const created = await createItem(userA.cookie, {
    title: "Planted",
    organizationId: userB.organizationId,
  });
  expect(created.organizationId).toBe(userA.organizationId);

  await app.request("PATCH", `/api/items/${created.id}`, {
    cookie: userA.cookie,
    body: { title: "Still planted", organizationId: userB.organizationId },
  });
  const [row] = await app.db
    .select()
    .from(items)
    .where(eq(items.id, created.id));
  expect(row).toMatchObject({
    title: "Still planted",
    organizationId: userA.organizationId,
  });
  expect(
    await listTitles(
      userA.cookie,
      `?organizationId=${userB.organizationId}`,
    ),
  ).not.toContain("Org 2 secret");
});

test("can't switch to an organization the user doesn't belong to", async () => {
  const { cookie } = await app.createOrgWithOwner("Outsider");
  const res = await app.request("POST", "/api/auth/organization/set-active", {
    cookie,
    body: { organizationId: userB.organizationId },
  });
  expect(res.status).toBe(403);
});

test("a user in two organizations sees only the active one", async () => {
  const user = await app.createOrgWithOwner("Home");
  const other = await app.createOrgWithOwner("Away");
  await app.db.insert(member).values({
    id: randomUUID(),
    userId: user.userId,
    organizationId: other.organizationId,
    role: "member",
    createdAt: new Date(),
  });
  await createItem(user.cookie, { title: "Home item" });
  await createItem(other.cookie, { title: "Away item" });

  expect(await listTitles(user.cookie)).toEqual(["Home item"]);
  await app.request("POST", "/api/auth/organization/set-active", {
    cookie: user.cookie,
    body: { organizationId: other.organizationId },
  });
  expect(await listTitles(user.cookie)).toEqual(["Away item"]);
});

test("removing a member cuts off their existing session", async () => {
  const user = await app.createOrgWithOwner("Leaver");
  await app.db.delete(member).where(eq(member.userId, user.userId));
  const res = await app.request("GET", "/api/items", { cookie: user.cookie });
  expect(res.status).toBe(403);
});
