import { afterAll, beforeAll, expect, test } from "vitest";
import {
  addQuestions,
  createClient,
  createExam,
  startAttempt,
  type Client,
} from "../helpers/exam.js";
import { createTestApp, type TestApp } from "../helpers/test-db.js";

let app: TestApp;
let admin: Client;
let examiner: Client;

beforeAll(async () => {
  app = await createTestApp();
  const org = await app.createOrgWithOwner("School");
  admin = createClient(app, org.cookie);
  const member = await app.addMember(org.organizationId);
  examiner = createClient(app, member.cookie);
}, 30_000);
afterAll(() => app?.close());

test("examiners can't manage anything", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const question = `/questions/${exam.questionIds[0]![0]}`;
  const student = { firstName: "A", lastName: "B", classId: exam.classId };
  const category = { name: "x", maxPoints: 1 };
  const body = { categoryId: exam.categoryIds[0], text: "x" };
  const draft = { title: "x", classIds: [], sections: [] };
  for (const [method, path, input] of [
    ["GET", "/classes"],
    ["POST", "/classes", { name: "x" }],
    ["GET", `/classes/${exam.classId}`],
    ["PUT", `/classes/${exam.classId}`, { name: "x" }],
    ["DELETE", `/classes/${exam.classId}`],
    ["GET", "/students"],
    ["POST", "/students", student],
    ["POST", "/students/bulk", { classId: exam.classId, students: [student] }],
    ["PUT", `/students/${exam.studentId}`, student],
    ["DELETE", `/students/${exam.studentId}`],
    ["GET", "/categories"],
    ["POST", "/categories", category],
    ["PUT", `/categories/${exam.categoryIds[0]}`, category],
    ["DELETE", `/categories/${exam.categoryIds[0]}`],
    ["GET", "/questions"],
    ["GET", question],
    ["POST", "/questions", body],
    ["PUT", question, body],
    ["PUT", `${question}/archived`, { archived: true }],
    ["DELETE", question],
    ["GET", `/exams/${exam.examId}`],
    ["GET", `/exams/${exam.examId}/check`],
    ["POST", "/exams", { title: "x" }],
    ["PUT", `/exams/${exam.examId}`, draft],
    ["POST", `/exams/${exam.examId}/create`],
    ["DELETE", `/exams/${exam.examId}`],
  ] as [string, string, unknown?][]) {
    expect(await examiner(method, path, input, 403)).toEqual({
      error: "admin_only",
    });
  }
});

test("an invited admin can manage, like the owner", async () => {
  const org = await app.createOrgWithOwner("Admins");
  const member = await app.addMember(org.organizationId, "admin");
  await createClient(app, member.cookie)("POST", "/classes", { name: "10-B" });
});

const generatedNumber = /^(?=.*\d)(?=.*[A-Z])[A-Z\d]{4}$/;

test("classes sort by number, and can't be deleted with students", async () => {
  const org = await app.createOrgWithOwner("Classes");
  const call = createClient(app, org.cookie);
  const ids: Record<string, string> = {};
  for (const name of ["10-A", "9-Ç", "9-C", " 9-D "]) {
    ids[name.trim()] = (await call("POST", "/classes", { name })).id;
  }
  const names = (await call("GET", "/classes")).map(
    (row: { name: string }) => row.name,
  );
  expect(names).toEqual(["9-C", "9-Ç", "9-D", "10-A"]);

  const student = await call("POST", "/students", {
    firstName: "Ali",
    lastName: "Kaya",
    studentNumber: " ",
    classId: ids["9-C"],
  });
  expect(student.studentNumber).toMatch(generatedNumber);
  const path = `/classes/${ids["9-C"]}`;
  expect(await call("DELETE", path, undefined, 409)).toEqual({
    error: "in_use",
  });
  await call("DELETE", `/students/${student.id}`);
  await call("DELETE", path);
  await call("GET", path, undefined, 404);
});

test("adds students in bulk, with their classes, and skips known ones", async () => {
  const org = await app.createOrgWithOwner("Bulk");
  const call = createClient(app, org.cookie);
  const { id: classId } = await call("POST", "/classes", { name: "9-I" });
  const ayse = { firstName: "Ayşe", lastName: "Işık", studentNumber: "12" };
  const ali = { firstName: "Ali", lastName: "Kaya" };
  const body = {
    classId,
    students: [
      ayse,
      { ...ali, className: " 9-ı " },
      { ...ali, className: "10-A" },
      { ...ali, className: "10-a" },
    ],
  };
  expect(await call("POST", "/students/bulk", body)).toEqual({
    added: 3,
    skipped: ["Ali Kaya"],
    createdClasses: ["10-A"],
  });
  const classes = await call("GET", "/classes");
  expect(classes).toMatchObject([
    { name: "9-I", studentCount: 2 },
    { name: "10-A", studentCount: 1 },
  ]);
  // Students without a number get their own; a given number is kept.
  const numbers: string[] = (await call("GET", "/students")).map(
    (row: { studentNumber: string }) => row.studentNumber,
  );
  expect(new Set(numbers).size).toBe(3);
  expect(numbers).toContain("12");
  for (const number of numbers.filter((value) => value !== "12")) {
    expect(number).toMatch(generatedNumber);
  }

  expect(await call("POST", "/students/bulk", body)).toMatchObject({
    added: 0,
    createdClasses: [],
  });
  // A known student under a new class name doesn't leave an empty class behind.
  const moved = { students: [{ ...ayse, className: "11-A" }] };
  expect(await call("POST", "/students/bulk", moved)).toEqual({
    added: 0,
    skipped: ["Ayşe Işık"],
    createdClasses: [],
  });

  // One bad row, or one without a class, rejects the whole list.
  const other = { firstName: "Can", lastName: "Er", className: "12-A" };
  for (const bad of [
    { ...other, lastName: " " },
    { ...other, className: "" },
  ]) {
    await call("POST", "/students/bulk", { students: [other, bad] }, 400);
  }
  expect(await call("GET", "/classes")).toEqual(classes);
});

test("rejects invalid input", async () => {
  const { id: categoryId } = await admin("POST", "/categories", {
    name: "Valid",
    maxPoints: 2.5,
  });
  const question = { categoryId, text: "x" };
  for (const [path, body] of [
    ["/classes", { name: "  " }],
    ["/categories", { name: "x", maxPoints: 0 }],
    ["/categories", { name: "x", maxPoints: 1.25 }],
    ["/questions", { ...question, text: " " }],
    ["/questions", { ...question, criteria: [{ kind: "count", label: "x" }] }],
    [
      "/questions",
      { ...question, criteria: [{ kind: "yes_no", label: "x", weight: 0 }] },
    ],
    ["/questions", { ...question, criteria: [{ kind: "nope", label: "x" }] }],
    ["/exams", { title: "" }],
  ] as [string, unknown][]) {
    await admin("POST", path, body, 400);
  }
  await admin("GET", "/classes/not-a-uuid", undefined, 400);
});

test("keeps criteria in order and defaults their weight to 1", async () => {
  const { id: categoryId } = await admin("POST", "/categories", {
    name: "Criteria",
    maxPoints: 4,
  });
  const [id] = await addQuestions(admin, categoryId, [
    {
      modelAnswer: "Eight",
      criteria: [
        { kind: "yes_no", label: "Right number" },
        { kind: "count", label: "Lists the planets", weight: 3, maxCount: 8 },
      ],
    },
  ]);
  const question = await admin("GET", `/questions/${id}`);
  expect(question).toMatchObject({
    modelAnswer: "Eight",
    criteria: [
      { label: "Right number", kind: "yes_no", weight: 1, maxCount: null },
      { label: "Lists the planets", kind: "count", weight: 3, maxCount: 8 },
    ],
  });
  await admin("PUT", `/questions/${id}`, {
    categoryId,
    text: "Changed",
    criteria: [{ kind: "scale", label: "Clear" }],
  });
  expect(await admin("GET", `/questions/${id}`)).toMatchObject({
    text: "Changed",
    modelAnswer: null,
    criteria: [{ label: "Clear", kind: "scale" }],
  });
});

test("deletes an unused question, and archives a drawn one", async () => {
  const exam = await createExam(admin, [{ maxPoints: 1, questions: [{}] }]);
  const [unused] = await addQuestions(admin, exam.categoryIds[0]!, [{}]);
  expect(await admin("DELETE", `/questions/${unused}`)).toMatchObject({
    archived: false,
  });
  await admin("GET", `/questions/${unused}`, undefined, 404);

  const attempt = await startAttempt(admin, exam);
  await admin(
    "POST",
    `/attempts/${attempt.id}/slots/${attempt.slotIds[0]}/draw`,
  );
  const drawn = exam.questionIds[0]![0]!;
  expect(await admin("DELETE", `/questions/${drawn}`)).toMatchObject({
    archived: true,
  });
  const inCategory = `/questions?categoryId=${exam.categoryIds[0]}`;
  expect(await admin("GET", inCategory)).toEqual([]);
  expect(await admin("GET", `${inCategory}&archived=true`)).toHaveLength(1);

  await admin("PUT", `/questions/${drawn}/archived`, { archived: false });
  expect(await admin("GET", inCategory)).toHaveLength(1);
});

test("creating an exam is blocked until it's complete", async () => {
  const { id } = await admin("POST", "/exams", { title: "Draft" });
  const check = () => admin("GET", `/exams/${id}/check`);
  const create = (status: number) =>
    admin("POST", `/exams/${id}/create`, undefined, status);
  const save = (classIds: string[], slots: (string | null)[][]) =>
    admin("PUT", `/exams/${id}`, {
      title: "Draft",
      classIds,
      sections: slots.map((categoryIds, index) => ({
        title: `Section ${index + 1}`,
        slots: categoryIds.map((categoryId) => ({ categoryId })),
      })),
    });

  expect((await check()).problems).toEqual([
    { code: "no_class" },
    { code: "no_section" },
  ]);
  expect(await create(409)).toEqual({ error: "exam_not_ready" });

  const { id: classId } = await admin("POST", "/classes", { name: "11-A" });
  const { id: categoryId } = await admin("POST", "/categories", {
    name: "Planets",
    maxPoints: 4,
  });
  const [archived] = await addQuestions(admin, categoryId, [{}, {}]);
  await admin("PUT", `/questions/${archived}/archived`, { archived: true });

  // The same category in two sections needs two questions.
  await save([classId], [[], [categoryId, null], [categoryId]]);
  expect((await check()).problems).toEqual([
    { code: "empty_section", section: 1 },
    { code: "slot_without_category", section: 2, slot: 2 },
    { code: "too_few_questions", category: "Planets", needed: 2, available: 1 },
  ]);
  await create(409);

  await save([classId], [[categoryId]]);
  expect(await check()).toEqual({
    problems: [],
    warnings: [{ code: "no_reroll_questions", category: "Planets" }],
  });
  await addQuestions(admin, categoryId, [{}]);
  expect(await check()).toEqual({ problems: [], warnings: [] });
  await create(200);
});

test("a draft is hidden from examiners, and a created exam is locked", async () => {
  const { id: draftId } = await admin("POST", "/exams", { title: "Hidden" });
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const visible = (await examiner("GET", "/exams")).map(
    (row: { id: string }) => row.id,
  );
  expect(visible).toContain(exam.examId);
  expect(visible).not.toContain(draftId);
  await examiner("GET", `/exams/${draftId}/students`, undefined, 404);
  await examiner(
    "POST",
    "/attempts",
    { examId: draftId, studentId: exam.studentId },
    409,
  );

  const locked = { title: "x", classIds: [], sections: [] };
  expect(await admin("PUT", `/exams/${exam.examId}`, locked, 409)).toEqual({
    error: "exam_locked",
  });
  await admin("POST", `/exams/${exam.examId}/create`, undefined, 409);
});

test("a category's new maximum doesn't change a created exam", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  await admin("PUT", `/categories/${exam.categoryIds[0]}`, {
    name: "Renamed",
    maxPoints: 10,
  });
  const attempt = await startAttempt(examiner, exam);
  expect(await examiner("GET", `/attempts/${attempt.id}`)).toMatchObject({
    maxPoints: 4,
  });
});

test("an exam that was run can't be deleted, nor its student", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  await startAttempt(examiner, exam);
  await admin("DELETE", `/exams/${exam.examId}`, undefined, 409);
  await admin("DELETE", `/students/${exam.studentId}`, undefined, 409);
  const { id } = await admin("POST", "/exams", { title: "Unused" });
  await admin("DELETE", `/exams/${id}`);
});

const idsOf = (rows: { id: string }[]) => rows.map(({ id }) => id);

test("an archived exam can't be started, but an attempt goes on", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const attempt = await startAttempt(examiner, exam);
  const archive = `/exams/${exam.examId}/archived`;
  await examiner("PUT", archive, { archived: true }, 403);
  await admin("PUT", archive, { archived: true });

  expect(idsOf(await examiner("GET", "/exams"))).not.toContain(exam.examId);
  expect(idsOf(await admin("GET", "/exams?archived=true"))).toContain(
    exam.examId,
  );
  await examiner("GET", `/exams/${exam.examId}/students`, undefined, 404);
  const start = { examId: exam.examId, studentId: exam.studentId };
  expect(await examiner("POST", "/attempts", start, 409)).toEqual({
    error: "exam_not_available",
  });
  await examiner(
    "POST",
    `/attempts/${attempt.id}/slots/${attempt.slotIds[0]}/draw`,
  );

  await admin("PUT", archive, { archived: false });
  await examiner("POST", "/attempts", start);
});

test("an archived student can't be examined, but keeps their history", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  await startAttempt(examiner, exam);
  const archive = `/students/${exam.studentId}/archived`;
  await examiner("PUT", archive, { archived: true }, 403);
  await admin("PUT", archive, { archived: true });

  const list = `/students?classId=${exam.classId}`;
  expect(await admin("GET", list)).toEqual([]);
  expect(idsOf(await admin("GET", `${list}&archived=true`))).toEqual([
    exam.studentId,
  ]);
  expect(await examiner("GET", `/exams/${exam.examId}/students`)).toEqual([]);
  const start = { examId: exam.examId, studentId: exam.studentId };
  expect(await examiner("POST", "/attempts", start, 409)).toEqual({
    error: "student_archived",
  });
  const student = await admin("GET", `/students/${exam.studentId}`);
  expect(student.attempts).toHaveLength(1);

  await admin("PUT", archive, { archived: false });
  expect(idsOf(await admin("GET", list))).toEqual([exam.studentId]);
});

test("erasing a student takes their attempts along, and nobody else's", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const { id: otherId } = await admin("POST", "/students", {
    firstName: "Can",
    lastName: "Demir",
    classId: exam.classId,
  });
  const erased = await startAttempt(examiner, exam);
  await examiner(
    "POST",
    `/attempts/${erased.id}/slots/${erased.slotIds[0]}/draw`,
  );
  const kept = await startAttempt(examiner, { ...exam, studentId: otherId });

  const erase = `/students/${exam.studentId}/erase`;
  await examiner("POST", erase, undefined, 403);
  await admin("POST", erase, undefined, 200);
  await admin("GET", `/students/${exam.studentId}`, undefined, 404);
  await admin("GET", `/attempts/${erased.id}`, undefined, 404);
  await admin("GET", `/attempts/${kept.id}`);
  await admin("GET", `/exams/${exam.examId}`);
});
