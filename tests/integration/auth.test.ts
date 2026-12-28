import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { invitation, member, user } from "../../src/server/db/schema.js";
import { INVITATION_HEADER } from "../../src/shared/invitation.js";
import {
  cookieFrom,
  createTestApp,
  password,
  type TestApp,
} from "../helpers/test-db.js";

let app: TestApp;
let owner: Awaited<ReturnType<TestApp["createOrgWithOwner"]>>;

beforeAll(async () => {
  app = await createTestApp();
  owner = await app.createOrgWithOwner("Acme");
}, 30_000);

afterAll(() => app?.close());

async function invite(email: string): Promise<string> {
  const res = await app.request("POST", "/api/auth/organization/invite-member", {
    cookie: owner.cookie,
    body: { email, role: "member" },
  });
  expect(res.status).toBe(200);
  return (await res.json()).id;
}

function signUp(email: string, invitationId?: string) {
  return app.request("POST", "/api/auth/sign-up/email", {
    headers: invitationId ? { [INVITATION_HEADER]: invitationId } : {},
    body: { name: "New user", email, password },
  });
}

async function expectRejected(res: Response, email: string) {
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ code: "INVITATION_REQUIRED" });
  expect(
    await app.db.select().from(user).where(eq(user.email, email)),
  ).toHaveLength(0);
}

test("signing in activates the user's organization", async () => {
  const res = await app.request("GET", "/api/auth/get-session", {
    cookie: owner.cookie,
  });
  expect(await res.json()).toMatchObject({
    user: { email: owner.email },
    session: { activeOrganizationId: owner.organizationId },
  });
});

test("rejects a wrong password", async () => {
  const res = await app.request("POST", "/api/auth/sign-in/email", {
    body: { email: owner.email, password: "wrong-password" },
  });
  expect(res.status).toBe(401);
});

test("rejects sign-up without an invitation", async () => {
  const email = "stranger@example.com";
  await expectRejected(await signUp(email), email);
});

test("rejects an invited email without the invitation ID", async () => {
  const email = "guessed@example.com";
  await invite(email);
  await expectRejected(await signUp(email), email);
});

test("rejects an invitation sent to a different email", async () => {
  const id = await invite("intended@example.com");
  const email = "other@example.com";
  await expectRejected(await signUp(email, id), email);
});

test("rejects expired and canceled invitations", async () => {
  const expired = "expired@example.com";
  const expiredId = await invite(expired);
  await app.db
    .update(invitation)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(invitation.id, expiredId));
  await expectRejected(await signUp(expired, expiredId), expired);

  const canceled = "canceled@example.com";
  const canceledId = await invite(canceled);
  await app.request("POST", "/api/auth/organization/cancel-invitation", {
    cookie: owner.cookie,
    body: { invitationId: canceledId },
  });
  await expectRejected(await signUp(canceled, canceledId), canceled);
});

test("an invited user signs up, joins and can use the organization", async () => {
  const email = "invited@example.com";
  const invitationId = await invite(email);
  const res = await signUp(email, invitationId);
  expect(res.status).toBe(200);
  const cookie = cookieFrom(res);

  expect((await app.request("GET", "/api/items", { cookie })).status).toBe(403);
  const accepted = await app.request(
    "POST",
    "/api/auth/organization/accept-invitation",
    { cookie, body: { invitationId } },
  );
  expect(accepted.status).toBe(200);
  expect((await app.request("GET", "/api/items", { cookie })).status).toBe(200);
  expect(
    await app.db.select().from(member).where(eq(member.role, "member")),
  ).toMatchObject([{ organizationId: owner.organizationId }]);
});

test("users can't create organizations", async () => {
  const res = await app.request("POST", "/api/auth/organization/create", {
    cookie: owner.cookie,
    body: { name: "Rogue", slug: "rogue" },
  });
  expect(res.status).toBe(403);
});

test("serves health and returns JSON 404 for unknown API routes", async () => {
  const health = await app.request("GET", "/api/health");
  expect(await health.json()).toEqual({ ok: true });

  const res = await app.request("GET", "/api/nope");
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: "Not found" });
});
