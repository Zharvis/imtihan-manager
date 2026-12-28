import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { member, organization } from "../../src/server/db/schema.js";
import { createTestApp, type TestApp } from "../helpers/test-db.js";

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
