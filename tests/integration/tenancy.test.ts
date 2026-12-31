import { randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import * as schema from "../../src/server/db/schema.js";
import {
  createClient,
  createExam,
  numberQuestion,
  startAttempt,
  upTo,
} from "../helpers/exam.js";
import { createTestApp, type TestApp } from "../helpers/test-db.js";

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp();
}, 30_000);
afterAll(() => app?.close());

const setBody = { questions: [{ text: "x" }, { text: "y" }] };

async function createOrgWithExam(name: string) {
  const owner = await app.createOrgWithOwner(name);
  const admin = createClient(app, owner.cookie);
  const exam = await createExam(admin, [
    { maxPoints: 4, questions: [1, 2, 3].map(() => numberQuestion(1, 9)) },
  ]);
  const attempt = await startAttempt(admin, exam);
  const { id: drawId } = await admin(
    "POST",
    `/attempts/${attempt.id}/slots/${attempt.slotIds[0]}/draw`,
  );
  const { id: setId } = await admin("POST", "/question-sets", setBody);
  const { userId } = await app.addMember(owner.organizationId);
  const [examiner] = await app.db
    .select({ id: schema.member.id })
    .from(schema.member)
    .where(eq(schema.member.userId, userId));
  return {
    ...owner,
    ...exam,
    admin,
    attempt,
    drawId: drawId as string,
    setId: setId as string,
    memberId: examiner!.id,
  };
}

type Org = Awaited<ReturnType<typeof createOrgWithExam>>;

/** Every route that takes an ID, aimed at one organization's rows. */
function routesInto(org: Org): [string, string, unknown?][] {
  const question = `/questions/${org.questionIds[0]![0]}`;
  const attempt = `/attempts/${org.attempt.id}`;
  const draw = `${attempt}/draws/${org.drawId}`;
  return [
    ["POST", `/members/${org.memberId}/password-reset`],
    ["GET", `/classes/${org.classId}`],
    ["PUT", `/classes/${org.classId}`, { name: "x" }],
    ["DELETE", `/classes/${org.classId}`],
    ["GET", `/students/${org.studentId}`],
    ["PUT", `/students/${org.studentId}/archived`, { archived: true }],
    ["POST", `/students/${org.studentId}/erase`],
    ["DELETE", `/students/${org.studentId}`],
    ["PUT", `/places/${org.placeIds[0]}`, { name: "x", parentId: null }],
    ["DELETE", `/places/${org.placeIds[0]}`],
    ["GET", question],
    ["PUT", `${question}/archived`, { archived: true }],
    ["DELETE", question],
    ["GET", `/question-sets/${org.setId}`],
    ["PUT", `/question-sets/${org.setId}`, setBody],
    ["PUT", `/question-sets/${org.setId}/archived`, { archived: true }],
    ["DELETE", `/question-sets/${org.setId}`],
    ["GET", `/exams/${org.examId}`],
    ["GET", `/exams/${org.examId}/check`],
    ["GET", `/exams/${org.examId}/students`],
    ["PUT", `/exams/${org.examId}`, { title: "x", classIds: [], sections: [] }],
    ["POST", `/exams/${org.examId}/copy`, { title: "x" }],
    ["POST", `/exams/${org.examId}/create`],
    ["PUT", `/exams/${org.examId}/archived`, { archived: true }],
    [
      "POST",
      `/exams/${org.examId}/delete-attempts`,
      { ids: [org.attempt.id] },
    ],
    ["DELETE", `/exams/${org.examId}`],
    ["POST", "/attempts", { examId: org.examId, studentId: org.studentId }],
    ["GET", attempt],
    ["POST", `${attempt}/slots/${org.attempt.slotIds[0]}/draw`],
    ["POST", `${draw}/reroll`],
    ["POST", `${draw}/replace-number`],
    ["PATCH", draw, { points: 1 }],
    ["POST", `${attempt}/finish`],
    ["POST", `${attempt}/cancel`],
    ["POST", `${attempt}/reopen`],
    ["POST", `${attempt}/take-over`],
    ["DELETE", attempt],
  ];
}

test("one organization can't read, change or delete another's rows", async () => {
  const a = await createOrgWithExam("One");
  const b = await createOrgWithExam("Two");
  const before = await b.admin("GET", `/attempts/${b.attempt.id}`);

  for (const [method, path, body] of routesInto(b)) {
    await a.admin(method, path, body, 404);
  }
  for (const list of [
    "/classes",
    "/students",
    "/places",
    "/questions",
    "/question-sets",
    "/exams",
    "/exams/progress",
    "/attempts",
  ]) {
    const mine = await a.admin("GET", list);
    const theirs = await b.admin("GET", list);
    const theirIds = theirs.map((row: { id: string }) => row.id);
    expect(mine.length, list).toBeGreaterThan(0);
    for (const row of mine) expect(theirIds, list).not.toContain(row.id);
  }

  expect(await a.admin("GET", `/attempts?examId=${b.examId}`)).toEqual([]);
  expect(await b.admin("GET", `/attempts/${b.attempt.id}`)).toEqual(before);
  await b.admin("GET", `/questions/${b.questionIds[0]![0]}`);
  await b.admin("GET", `/question-sets/${b.setId}`);
});

test("rows can't point at another organization's rows", async () => {
  const a = await createOrgWithExam("Three");
  const b = await createOrgWithExam("Four");
  const student = { firstName: "A", lastName: "B", classId: b.classId };
  await a.admin("POST", "/students", student, 400);
  await a.admin("PUT", `/students/${a.studentId}`, student, 400);
  await a.admin(
    "POST",
    "/students/bulk",
    { classId: b.classId, students: [{ firstName: "A", lastName: "B" }] },
    400,
  );
  const question = { placeId: b.placeIds[0], text: "x" };
  await a.admin("POST", "/questions", question, 400);
  await a.admin("PUT", `/questions/${a.questionIds[0]![0]}`, question, 400);

  const mine = a.questionIds[0]!;
  const theirs = b.questionIds[0]!;
  for (const move of [
    { ids: mine, placeId: b.placeIds[0] },
    { ids: [mine[0], theirs[0]], placeId: null },
    { setIds: [a.setId, b.setId], placeId: null },
  ]) {
    await a.admin("POST", "/questions/move", move, 400);
  }
  expect((await a.admin("GET", `/questions/${mine[0]}`)).placeId).toBe(
    a.placeIds[0],
  );
  const set = { ...setBody, placeId: b.placeIds[0] };
  await a.admin("POST", "/question-sets", set, 400);
  await a.admin("PUT", `/question-sets/${a.setId}`, set, 400);
  const { questions } = await b.admin("GET", `/question-sets/${b.setId}`);
  const stolen = { questions: [{ id: questions[0].id, text: "x" }, { text: "y" }] };
  await a.admin("PUT", `/question-sets/${a.setId}`, stolen, 400);
  const under = { name: "x", parentId: b.placeIds[0] };
  await a.admin("POST", "/places", under, 400);
  await a.admin("PUT", `/places/${a.placeIds[0]}`, under, 400);

  const { id } = await a.admin("POST", "/exams", { title: "Draft" });
  const draft = { title: "Draft", classIds: [], sections: [] };
  await a.admin(
    "PUT",
    `/exams/${id}`,
    { ...draft, classIds: [b.classId] },
    400,
  );
  const slots = [{ minPoints: 0, maxPoints: 1, questionIds: [theirs[0]] }];
  const sections = [{ title: "x", slots }];
  await a.admin("PUT", `/exams/${id}`, { ...draft, sections }, 400);
  const linked = [{ linkedPoints: upTo(1, 1), setIds: [b.setId] }];
  await a.admin(
    "PUT",
    `/exams/${id}`,
    { ...draft, sections: [{ title: "x", slots: linked }] },
    400,
  );

  await a.admin(
    "POST",
    "/attempts",
    { examId: a.examId, studentId: b.studentId },
    404,
  );
  await a.admin(
    "POST",
    `/attempts/${a.attempt.id}/slots/${b.attempt.slotIds[0]}/draw`,
    undefined,
    404,
  );
});

test("bulk adding neither reads nor fills another organization's classes", async () => {
  const a = await createOrgWithExam("BulkOne");
  const b = await createOrgWithExam("BulkTwo");
  const row = { firstName: "Can", lastName: "Er", studentNumber: "1" };
  const body = { students: [{ ...row, className: "Shared" }] };
  await b.admin("POST", "/students/bulk", body);
  const before = await b.admin("GET", "/students");
  expect(await a.admin("POST", "/students/bulk", body)).toEqual({
    added: 1,
    skipped: [],
    createdClasses: ["Shared"],
  });
  expect(await b.admin("GET", "/students")).toEqual(before);
});

test("bulk adding neither reads nor fills another organization's places", async () => {
  const a = await createOrgWithExam("ListOne");
  const b = await createOrgWithExam("ListTwo");
  const body = { questions: [{ text: "x", field: "Shared", course: "Same" }] };
  await b.admin("POST", "/questions/bulk", body);
  const read = async () => [
    await b.admin("GET", "/questions"),
    await b.admin("GET", "/places"),
  ];
  const before = await read();
  expect(await a.admin("POST", "/questions/bulk", body)).toEqual({
    added: 1,
    skipped: 0,
    createdPlaces: [["Shared"], ["Shared", "Same"]],
  });
  expect(await read()).toEqual(before);
});

test("bulk adding neither reads nor fills another organization's sets", async () => {
  const a = await createOrgWithExam("SetsOne");
  const b = await createOrgWithExam("SetsTwo");
  const body = { sets: [{ field: "Shared", ...setBody }] };
  await b.admin("POST", "/question-sets/bulk", body);
  const before = await b.admin("GET", "/question-sets");
  expect(await a.admin("POST", "/question-sets/bulk", body)).toEqual({
    added: 1,
    skipped: 0,
    createdPlaces: [["Shared"]],
  });
  expect(await b.admin("GET", "/question-sets")).toEqual(before);
});

test("ignores an organizationId sent by the client", async () => {
  const a = await app.createOrgWithOwner("Five");
  const b = await app.createOrgWithOwner("Six");
  const admin = createClient(app, a.cookie);
  const body = { name: "Planted", organizationId: b.organizationId };
  const created = await admin("POST", "/classes", body);
  expect(created.organizationId).toBe(a.organizationId);
  const updated = await admin("PUT", `/classes/${created.id}`, body);
  expect(updated.organizationId).toBe(a.organizationId);
});

test("every route needs a session", async () => {
  const org = await createOrgWithExam("Seven");
  const lists: [string, string, unknown?][] = [
    "/me",
    "/classes",
    "/students",
    "/places",
    "/questions",
    "/question-sets",
    "/exams",
    "/attempts",
  ].map((path) => ["GET", path]);
  lists.push(["POST", "/students/bulk", { students: [] }]);
  lists.push(["POST", "/questions/bulk", { questions: [] }]);
  lists.push(["POST", "/question-sets/bulk", { sets: [] }]);
  for (const [method, path, body] of [...lists, ...routesInto(org)]) {
    const res = await app.request(method, `/api${path}`, { body });
    expect(res.status, `${method} ${path}`).toBe(401);
  }
});

test("can't switch to an organization the user doesn't belong to", async () => {
  const { cookie } = await app.createOrgWithOwner("Outsider");
  const other = await app.createOrgWithOwner("Target");
  const res = await app.request("POST", "/api/auth/organization/set-active", {
    cookie,
    body: { organizationId: other.organizationId },
  });
  expect(res.status).toBe(403);
});

test("a user in two organizations sees only the active one, with its role", async () => {
  const home = await app.createOrgWithOwner("Home");
  const away = await app.createOrgWithOwner("Away");
  await app.db.insert(schema.member).values({
    id: randomUUID(),
    userId: home.userId,
    organizationId: away.organizationId,
    role: "member",
    createdAt: new Date(),
  });
  const user = createClient(app, home.cookie);
  await user("POST", "/classes", { name: "Home class" });
  expect(await user("GET", "/me")).toMatchObject({ isAdmin: true });

  await app.request("POST", "/api/auth/organization/set-active", {
    cookie: home.cookie,
    body: { organizationId: away.organizationId },
  });
  expect(await user("GET", "/me")).toMatchObject({ isAdmin: false });
  await user("GET", "/classes", undefined, 403);
});

test("removing a member cuts off their existing session", async () => {
  const user = await app.createOrgWithOwner("Leaver");
  await app.db
    .delete(schema.member)
    .where(eq(schema.member.userId, user.userId));
  await createClient(app, user.cookie)("GET", "/classes", undefined, 403);
});

test("deleting an organization deletes everything in it", async () => {
  const org = await createOrgWithExam("Doomed");
  await app.db
    .delete(schema.organization)
    .where(eq(schema.organization.id, org.organizationId));
  for (const table of [
    schema.classes,
    schema.students,
    schema.places,
    schema.questions,
    schema.questionSets,
    schema.exams,
    schema.slotQuestions,
    schema.attempts,
    schema.draws,
  ]) {
    const [row] = await app.db
      .select({ left: count() })
      .from(table)
      .where(eq(table.organizationId, org.organizationId));
    expect(row!.left).toBe(0);
  }
});
