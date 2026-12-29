import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { member, organization, verification } from "../../src/server/db/schema.js";
import {
  createTestApp,
  password as oldPassword,
  type TestApp,
} from "../helpers/test-db.js";

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp();
}, 30_000);
afterAll(() => app?.close());

async function createSchool(name: string) {
  const owner = await app.createOrgWithOwner(name);
  const add = async (role: string) => {
    const user = await app.addMember(owner.organizationId, role);
    return { ...user, memberId: await memberId(user.userId) };
  };
  return {
    owner: { ...owner, memberId: await memberId(owner.userId) },
    admin: await add("admin"),
    examiner: await add("member"),
    otherExaminer: await add("member"),
  };
}

async function memberId(userId: string) {
  const [row] = await app.db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, userId));
  return row!.id;
}

async function roleOf(id: string) {
  const [row] = await app.db.select().from(member).where(eq(member.id, id));
  return row?.role;
}

const setRole = (cookie: string, id: string, role: string) =>
  app.request("POST", "/api/auth/organization/update-member-role", {
    cookie,
    body: { memberId: id, role },
  });
const remove = (cookie: string, id: string) =>
  app.request("POST", "/api/auth/organization/remove-member", {
    cookie,
    body: { memberIdOrEmail: id },
  });
const status = async (cookie: string, path: string) =>
  (await app.request("GET", `/api${path}`, { cookie })).status;

test("a new role applies to the member's open session", async () => {
  const { admin, examiner } = await createSchool("Roles");
  expect(await status(examiner.cookie, "/classes")).toBe(403);
  expect((await setRole(admin.cookie, examiner.memberId, "admin")).status).toBe(200);
  expect(await status(examiner.cookie, "/classes")).toBe(200);
  expect((await setRole(admin.cookie, examiner.memberId, "member")).status).toBe(200);
  expect(await status(examiner.cookie, "/classes")).toBe(403);
});

test("an admin removes a member, whose open session stops working", async () => {
  const { admin, examiner } = await createSchool("Removal");
  expect(await status(examiner.cookie, "/me")).toBe(200);
  expect((await remove(admin.cookie, examiner.memberId)).status).toBe(200);
  expect(await status(examiner.cookie, "/me")).toBe(403);
});

test("examiners can't manage members, nor can admins touch the owner", async () => {
  const { owner, admin, examiner, otherExaminer } = await createSchool("Limits");
  const refused = [
    await setRole(examiner.cookie, examiner.memberId, "admin"),
    await setRole(examiner.cookie, otherExaminer.memberId, "admin"),
    await remove(examiner.cookie, otherExaminer.memberId),
    await setRole(admin.cookie, admin.memberId, "owner"),
    await setRole(admin.cookie, owner.memberId, "member"),
    await remove(admin.cookie, owner.memberId),
    await remove(owner.cookie, owner.memberId),
  ];
  for (const res of refused) expect(res.ok).toBe(false);
  expect(await roleOf(owner.memberId)).toBe("owner");
  expect(await roleOf(admin.memberId)).toBe("admin");
  expect(await roleOf(examiner.memberId)).toBe("member");
  expect(await roleOf(otherExaminer.memberId)).toBe("member");
});

test("an admin can't manage another organization's members", async () => {
  const a = await createSchool("Here");
  const b = await createSchool("There");
  const target = b.examiner.memberId;
  expect((await setRole(a.owner.cookie, target, "admin")).ok).toBe(false);
  expect((await remove(a.owner.cookie, target)).ok).toBe(false);
  expect(await roleOf(target)).toBe("member");
});

test("even the owner can't delete the organization", async () => {
  const { owner } = await createSchool("Kept");
  const res = await app.request("POST", "/api/auth/organization/delete", {
    cookie: owner.cookie,
    body: { organizationId: owner.organizationId },
  });
  expect(res.status).toBe(404);
  expect(
    await app.db
      .select()
      .from(organization)
      .where(eq(organization.id, owner.organizationId)),
  ).toHaveLength(1);
});

const newPassword = "a-brand-new-password";
const createLink = (cookie: string, id: string) =>
  app.request("POST", `/api/members/${id}/password-reset`, { cookie });
const tokenFrom = async (res: Response) => {
  expect(res.status).toBe(201);
  return (await res.json()).token as string;
};
const useLink = (token: string, password = newPassword) =>
  app.request("POST", "/api/auth/reset-password", {
    body: { token, newPassword: password },
  });
const signInStatus = async (email: string, password: string) =>
  (
    await app.request("POST", "/api/auth/sign-in/email", {
      body: { email, password },
    })
  ).status;

test("a reset link sets a new password once and ends open sessions", async () => {
  const { admin, examiner } = await createSchool("Reset");
  const token = await tokenFrom(await createLink(admin.cookie, examiner.memberId));
  // The database, and so a backup, doesn't hold the usable token.
  const stored = await app.db.select().from(verification);
  expect(JSON.stringify(stored)).not.toContain(token);

  expect((await useLink(token, "short")).status).toBe(400);
  expect((await useLink(token)).status).toBe(200);
  expect(await status(examiner.cookie, "/me")).toBe(401);
  expect(await signInStatus(examiner.email, oldPassword)).toBe(401);
  expect(await signInStatus(examiner.email, newPassword)).toBe(200);
  expect((await useLink(token, "another-password")).status).toBe(400);
});

test("replaced and expired reset links stop working", async () => {
  const { admin, examiner } = await createSchool("Links");
  const first = await tokenFrom(await createLink(admin.cookie, examiner.memberId));
  const second = await tokenFrom(await createLink(admin.cookie, examiner.memberId));
  expect((await useLink(first)).status).toBe(400);
  await app.db
    .update(verification)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(verification.value, examiner.userId));
  expect((await useLink(second)).status).toBe(400);
  expect(await signInStatus(examiner.email, oldPassword)).toBe(200);
});

test("reset links aren't for examiners to make, nor for owners or oneself", async () => {
  const { owner, admin, examiner, otherExaminer } = await createSchool("Refused");
  for (const [cookie, id] of [
    [examiner.cookie, otherExaminer.memberId],
    [admin.cookie, owner.memberId],
    [admin.cookie, admin.memberId],
  ] as const) {
    expect((await createLink(cookie, id)).status).toBe(403);
  }
  // Nobody can request one by email either.
  const res = await app.request("POST", "/api/auth/request-password-reset", {
    body: { email: examiner.email },
  });
  expect(res.status).toBe(400);
  for (const { userId } of [owner, admin, otherExaminer, examiner]) {
    expect(
      await app.db.select().from(verification).where(eq(verification.value, userId)),
    ).toHaveLength(0);
  }
});

test("a reset link can't reach another organization through a shared member", async () => {
  const a = await createSchool("Shared");
  const b = await createSchool("Private");
  const token = await tokenFrom(
    await createLink(a.admin.cookie, a.examiner.memberId),
  );

  const invited = await app.request(
    "POST",
    "/api/auth/organization/invite-member",
    {
      cookie: b.owner.cookie,
      body: { email: a.examiner.email, role: "member" },
    },
  );
  const { id: invitationId } = await invited.json();
  const accepted = await app.request(
    "POST",
    "/api/auth/organization/accept-invitation",
    { cookie: a.examiner.cookie, body: { invitationId } },
  );
  expect(accepted.status).toBe(200);

  expect((await useLink(token)).status).toBe(400);
  const res = await createLink(a.admin.cookie, a.examiner.memberId);
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: "member_elsewhere" });
});
