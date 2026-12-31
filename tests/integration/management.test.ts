import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { classes, questions, questionSets } from "../../src/server/db/schema.js";
import {
  addQuestions,
  createClient,
  createExam,
  createExamWithSets,
  numberQuestion,
  startAttempt,
  upTo,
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

const idsOf = (rows: { id: string }[]) => rows.map(({ id }) => id);

test("examiners can't manage anything", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const question = `/questions/${exam.questionIds[0]![0]}`;
  const student = { firstName: "A", lastName: "B", classId: exam.classId };
  const place = { name: "x", parentId: null };
  const body = { placeId: exam.placeIds[0], text: "x" };
  const set = { questions: [{ text: "x" }, { text: "y" }] };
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
    ["GET", "/places"],
    ["POST", "/places", place],
    ["PUT", `/places/${exam.placeIds[0]}`, place],
    ["DELETE", `/places/${exam.placeIds[0]}`],
    ["POST", "/questions/move", { ids: exam.questionIds[0], placeId: null }],
    ["GET", "/questions"],
    ["GET", question],
    ["POST", "/questions", body],
    ["POST", "/questions/bulk", { questions: [{ text: "x" }] }],
    ["PUT", question, body],
    ["PUT", `${question}/archived`, { archived: true }],
    ["DELETE", question],
    ["GET", "/question-sets"],
    ["GET", `/question-sets/${exam.examId}`],
    ["POST", "/question-sets", set],
    ["POST", "/question-sets/bulk", { sets: [set] }],
    ["PUT", `/question-sets/${exam.examId}`, set],
    ["PUT", `/question-sets/${exam.examId}/archived`, { archived: true }],
    ["DELETE", `/question-sets/${exam.examId}`],
    ["GET", `/exams/${exam.examId}`],
    ["GET", `/exams/${exam.examId}/check`],
    ["POST", "/exams", { title: "x" }],
    ["PUT", `/exams/${exam.examId}`, draft],
    ["POST", `/exams/${exam.examId}/copy`, { title: "x" }],
    ["POST", `/exams/${exam.examId}/create`],
    [
      "POST",
      `/exams/${exam.examId}/delete-attempts`,
      { ids: [exam.examId] },
    ],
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

test("adds questions in bulk, with their places, and skips known ones", async () => {
  const org = await app.createOrgWithOwner("QuestionList");
  const call = createClient(app, org.cookie);
  const { id: fieldId } = await call("POST", "/places", {
    name: "Işık",
    parentId: null,
  });
  const body = {
    questions: [
      { text: "First", modelAnswer: "Yes", field: " ışık ", course: "Optik" },
      { text: "Second", field: "Işık", course: "optik", topic: "Renk" },
      { text: "First", field: "Işık" },
      { text: " first ", field: "IŞIK" },
      { text: "First" },
      { text: "Third", field: "Ses", course: "Optik" },
    ],
  };
  expect(await call("POST", "/questions/bulk", body)).toEqual({
    added: 5,
    skipped: 1,
    createdPlaces: [
      ["ışık", "Optik"],
      ["Işık", "optik", "Renk"],
      ["Ses"],
      ["Ses", "Optik"],
    ],
  });

  const places = await call("GET", "/places");
  expect(places).toHaveLength(5);
  const idOf = (name: string, parentId: string | null) =>
    places.find(
      (place: { name: string; parentId: string | null }) =>
        place.name === name && place.parentId === parentId,
    ).id;
  const optics = idOf("Optik", fieldId);
  const rows = await call("GET", "/questions");
  // In the order of the list.
  expect(rows).toMatchObject([
    { text: "First", placeId: optics },
    { text: "Second", placeId: idOf("Renk", optics) },
    { text: "First", placeId: fieldId },
    { text: "First", placeId: null },
    { text: "Third", placeId: idOf("Optik", idOf("Ses", null)) },
  ]);
  expect(await call("GET", `/questions/${rows[0].id}`)).toMatchObject({
    modelAnswer: "Yes",
    criteria: [],
  });

  expect(await call("POST", "/questions/bulk", body)).toEqual({
    added: 0,
    skipped: 6,
    createdPlaces: [],
  });

  // One bad row rejects the whole list.
  for (const bad of [
    { text: " " },
    { text: "x", course: "No field" },
    { text: "x", field: "No course", topic: "x" },
  ]) {
    const questions = [{ text: "Fine", field: "New" }, bad];
    await call("POST", "/questions/bulk", { questions }, 400);
  }
  expect(await call("GET", "/places")).toEqual(places);
});

test("rejects invalid input", async () => {
  const question = { text: "x" };
  const { id: examId } = await admin("POST", "/exams", { title: "Points" });
  for (const maxPoints of [0, 1.25, 1000.5]) {
    const slots = [{ minPoints: 0, maxPoints, questionIds: [] }];
    const body = { title: "x", classIds: [], sections: [{ title: "x", slots }] };
    await admin("PUT", `/exams/${examId}`, body, 400);
  }
  for (const minPoints of [-0.5, 1.25, null, undefined]) {
    const slots = [{ minPoints, maxPoints: 4, questionIds: [] }];
    const body = { title: "x", classIds: [], sections: [{ title: "x", slots }] };
    await admin("PUT", `/exams/${examId}`, body, 400);
  }
  for (const [path, body] of [
    ["/classes", { name: "  " }],
    ["/places", { name: " ", parentId: null }],
    ["/questions/move", { ids: [], placeId: null }],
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
  const [id] = await addQuestions(admin, null, [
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
    placeId: null,
    type: "basic",
    modelAnswer: "Eight",
    criteria: [
      { label: "Right number", kind: "yes_no", weight: 1, maxCount: null },
      { label: "Lists the planets", kind: "count", weight: 3, maxCount: 8 },
    ],
  });
  await admin("PUT", `/questions/${id}`, {
    text: "Changed",
    criteria: [{ kind: "scale", label: "Clear" }],
  });
  expect(await admin("GET", `/questions/${id}`)).toMatchObject({
    text: "Changed",
    modelAnswer: null,
    criteria: [{ label: "Clear", kind: "scale" }],
  });
});

test("a number question needs its placeholder and a range, and keeps its type", async () => {
  const valid = numberQuestion(0, 1_000_000);
  for (const change of [
    { text: "Read page {sayi}" },
    { minNumber: null },
    { maxNumber: undefined },
    { minNumber: 5, maxNumber: 5 },
    { minNumber: 6, maxNumber: 5 },
    { minNumber: -1 },
    { minNumber: 0.5 },
    { maxNumber: 1_000_001 },
    { type: "basic" },
    { type: "other" },
  ]) {
    await admin("POST", "/questions", { ...valid, ...change }, 400);
  }
  const [id, basicId] = await addQuestions(admin, null, [
    valid,
    { text: "Plain {sayı}" },
  ]);
  const path = `/questions/${id}`;
  expect(await admin("GET", path)).toMatchObject(valid);
  expect(await admin("GET", `/questions/${basicId}`)).toMatchObject({
    type: "basic",
    minNumber: null,
    maxNumber: null,
  });
  const listed = await admin("GET", "/questions");
  expect(listed.find((row: { id: string }) => row.id === id)).toMatchObject(
    valid,
  );

  const edited = numberQuestion(3, 9, "Recite {sayı} and {sayı}");
  await admin("PUT", path, edited);
  expect(await admin("GET", path)).toMatchObject(edited);
  for (const [target, body] of [
    [path, { text: "Now basic" }],
    [`/questions/${basicId}`, valid],
  ] as const) {
    expect(await admin("PUT", target, body, 409)).toEqual({
      error: "question_type_locked",
    });
  }
  expect(await admin("GET", path)).toMatchObject(edited);
});

const active = async () =>
  idsOf(await admin("GET", "/questions"));
const archivedIds = async () =>
  idsOf(await admin("GET", "/questions?archived=true"));

/** Saves a draft with one section, and a slot for each list of questions. */
async function saveDraft(slots: string[][], classIds: string[] = []) {
  const { id } = await admin("POST", "/exams", { title: "Draft" });
  await admin("PUT", `/exams/${id}`, {
    title: "Draft",
    classIds,
    sections: [
      {
        title: "Only",
        slots: slots.map((questionIds) => ({ minPoints: 0, maxPoints: 1, questionIds })),
      },
    ],
  });
  return id as string;
}

test("deletes a question from drafts, and archives one a created exam uses", async () => {
  const exam = await createExam(admin, [{ maxPoints: 1, questions: [{}, {}] }]);
  const [used, other] = exam.questionIds[0]! as [string, string];
  const [unused] = (await addQuestions(admin, null, [{}])) as [string];
  const draftId = await saveDraft([[unused, used]]);
  const picked = async () =>
    (await admin("GET", `/exams/${draftId}`)).sections[0].slots[0].questions;

  expect(await admin("DELETE", `/questions/${unused}`)).toEqual({
    id: unused,
    archived: false,
  });
  await admin("GET", `/questions/${unused}`, undefined, 404);
  expect(idsOf(await picked())).toEqual([used]);

  expect(await admin("DELETE", `/questions/${used}`)).toMatchObject({
    archived: true,
  });
  expect(await picked()).toMatchObject([{ id: used, archived: true }]);
  expect(await active()).not.toContain(used);
  expect(await archivedIds()).toContain(used);

  // The exam now needs the other one.
  for (const [method, path, body] of [
    ["DELETE", `/questions/${other}`],
    ["PUT", `/questions/${other}/archived`, { archived: true }],
  ] as [string, string, unknown?][]) {
    expect(await admin(method, path, body, 409)).toEqual({
      error: "question_needed",
      detail: "Oral",
    });
  }
  expect(await active()).toContain(other);

  // An archived exam needs nothing, but can't come back without questions.
  const archive = `/exams/${exam.examId}/archived`;
  await admin("PUT", archive, { archived: true });
  await admin("PUT", `/questions/${other}/archived`, { archived: true });
  expect(await admin("PUT", archive, { archived: false }, 409)).toEqual({
    error: "exam_cannot_fill",
  });
  await admin("PUT", `/questions/${other}/archived`, { archived: false });
  await admin("PUT", archive, { archived: false });
});

test("places form a tree of fields, courses and topics", async () => {
  const add = async (name: string, parentId: string | null = null) =>
    (await admin("POST", "/places", { name, parentId })).id as string;
  const taken = { error: "place_name_taken" };
  const math = await add("Math");
  const physics = await add("Physics");
  const calculus = await add("Calculus", math);
  const intro = await add("Intro", calculus);
  const mechanics = await add("Mechanics", physics);
  await add("Intro", mechanics);

  const all = await admin("GET", "/places");
  expect(all.find((row: { id: string }) => row.id === intro)).toEqual({
    id: intro,
    level: "topic",
    parentId: calculus,
    name: "Intro",
    questionCount: 0,
    setCount: 0,
  });
  const tooDeep = { name: "x", parentId: intro };
  await admin("POST", "/places", tooDeep, 400);
  for (const [name, parentId] of [
    [" math ", null],
    ["calculus", math],
  ]) {
    expect(await admin("POST", "/places", { name, parentId }, 409)).toEqual(
      taken,
    );
  }

  // Moving keeps the level and takes what's below along.
  const move = (id: string, name: string, parentId: string | null, status = 200) =>
    admin("PUT", `/places/${id}`, { name, parentId }, status);
  await move(calculus, "Calculus", null, 400);
  await move(calculus, "Calculus", mechanics, 400);
  expect(await move(intro, "Intro", mechanics, 409)).toEqual(taken);
  await move(calculus, "calculus", physics);

  const [inTopic, inCourse, elsewhere] = (await addQuestions(admin, intro, [
    {},
    { placeId: calculus },
    { placeId: math },
  ])) as [string, string, string];
  const placeOf = async (id: string) =>
    (await admin("GET", `/questions/${id}`)).placeId;
  await admin("DELETE", `/places/${calculus}`);
  expect(await placeOf(inTopic)).toBe(physics);
  expect(await placeOf(inCourse)).toBe(physics);
  expect(idsOf(await admin("GET", "/places"))).not.toContain(intro);
  await admin("DELETE", `/places/${physics}`);
  expect(await placeOf(inTopic)).toBeNull();
  expect(await placeOf(elsewhere)).toBe(math);

  const ids = [inTopic, inCourse];
  expect(
    await admin("POST", "/questions/move", { ids, placeId: math }, 200),
  ).toEqual({ moved: 2 });
  expect(await placeOf(inCourse)).toBe(math);
});

test("saving a draft says so when something it uses was just deleted", async () => {
  const { id: examId } = await admin("POST", "/exams", { title: "Before" });
  const { id: classId } = await admin("POST", "/classes", { name: "9-A" });
  const [questionId] = await addQuestions(admin, null, [{}]);
  const { id: setId } = await admin("POST", "/question-sets", {
    questions: [{ text: "a" }, { text: "b" }],
  });
  const points = { minPoints: 0, maxPoints: 1 };
  const picks = [{ ...points, questionIds: [questionId] }];
  const links = [{ linkedPoints: [points, points], setIds: [setId] }];
  const cases = [
    { table: questionSets, id: setId, classIds: [], slots: links },
    { table: questions, id: questionId!, classIds: [], slots: picks },
    { table: classes, id: classId, classIds: [classId], slots: [] },
  ];
  for (const { table, id, classIds, slots } of cases) {
    // Deletes it at the last moment before the save's own transaction.
    const transaction = app.db.transaction.bind(app.db);
    const spy = vi.spyOn(app.db, "transaction");
    spy.mockImplementationOnce(async (...args) => {
      await app.db.delete(table).where(eq(table.id, id));
      return transaction(...args);
    });
    const draft = {
      title: "After",
      classIds,
      sections: [{ title: "Part 1", slots }],
    };
    expect(await admin("PUT", `/exams/${examId}`, draft, 400)).toEqual({
      error: "invalid_reference",
    });
    spy.mockRestore();
  }
  expect(await admin("GET", `/exams/${examId}`)).toMatchObject({
    title: "Before",
    sections: [],
  });
});

test("creating an exam is blocked until it's complete", async () => {
  const { id } = await admin("POST", "/exams", { title: "Draft" });
  const check = () => admin("GET", `/exams/${id}/check`);
  const create = (status: number) =>
    admin("POST", `/exams/${id}/create`, undefined, status);
  type Slot = {
    minPoints: number;
    maxPoints: number | null;
    questionIds: string[];
  };
  const save = (classIds: string[], sections: Slot[][]) =>
    admin("PUT", `/exams/${id}`, {
      title: "Draft",
      classIds,
      sections: sections.map((slots, index) => ({
        title: `Section ${index + 1}`,
        slots,
      })),
    });

  expect((await check()).problems).toEqual([
    { code: "no_class" },
    { code: "no_section" },
  ]);
  expect(await create(409)).toEqual({ error: "exam_not_ready" });

  const { id: classId } = await admin("POST", "/classes", { name: "11-A" });
  const [archived, first, second, third] = (await addQuestions(admin, null, [
    {},
    {},
    {},
    {},
  ])) as [string, string, string, string];
  await admin("PUT", `/questions/${archived}/archived`, { archived: true });
  const slot = (...questionIds: string[]) => ({ minPoints: 0, maxPoints: 4, questionIds });

  await save(
    [classId],
    [[], [slot(first), { minPoints: 0, maxPoints: null, questionIds: [] }], [slot(first)]],
  );
  expect((await check()).problems).toEqual([
    { code: "empty_section", section: 1 },
    { code: "slot_without_points", section: 2, slot: 2 },
    { code: "slot_without_questions", section: 2, slot: 2 },
    {
      code: "too_few_questions",
      slots: [
        { section: 2, slot: 1 },
        { section: 3, slot: 1 },
      ],
      available: 1,
    },
  ]);
  await create(409);
  // A minimum can be saved before it makes sense, but not used.
  const ranged = (minPoints: number, maxPoints: number | null) => ({
    minPoints,
    maxPoints,
    questionIds: [first],
  });
  for (const minPoints of [4, 4.5]) {
    await save([classId], [[ranged(minPoints, 4)]]);
    expect((await check()).problems).toEqual([
      { code: "minimum_not_below_maximum", section: 1, slot: 1 },
    ]);
    await create(409);
  }
  await save([classId], [[ranged(4, null)]]);
  expect((await check()).problems).toEqual([
    { code: "slot_without_points", section: 1, slot: 1 },
  ]);
  await save([classId], [[ranged(3.5, 4)]]);
  expect((await check()).problems).toEqual([]);
  expect((await admin("GET", `/exams/${id}`)).sections[0].slots).toMatchObject([
    { minPoints: 3.5, maxPoints: 4 },
  ]);
  // Archived questions don't count.
  await save([classId], [[slot(archived)]]);
  expect((await check()).problems).toEqual([
    { code: "slot_without_questions", section: 1, slot: 1 },
  ]);

  // The second slot has a choice, but not once the first has its question.
  await save([classId], [[slot(first), slot(first, second)]]);
  expect(await check()).toEqual({
    problems: [],
    warnings: [
      { code: "no_reroll_questions", section: 1, slot: 1 },
      { code: "no_reroll_questions", section: 1, slot: 2 },
    ],
  });
  await save([classId], [[slot(first), slot(first, second, third)]]);
  expect((await check()).warnings).toEqual([
    { code: "no_reroll_questions", section: 1, slot: 1 },
  ]);
  await create(200);
});

test("a fixed slot needs a heading and points, but no questions", async () => {
  const { id: classId } = await admin("POST", "/classes", { name: "11-B" });
  const [question] = (await addQuestions(admin, null, [{}])) as [string];
  const { id } = await admin("POST", "/exams", { title: "Fixed" });
  const path = `/exams/${id}`;
  const points = { minPoints: 0, maxPoints: 4 };
  const save = (slots: object[], status = 200) =>
    admin(
      "PUT",
      path,
      {
        title: "Fixed",
        classIds: [classId],
        sections: [
          { title: "Only fixed", slots: [{ ...points, heading: "Overall" }] },
          { title: "Mixed", slots },
        ],
      },
      status,
    );
  const check = () => admin("GET", `${path}/check`);

  // An unfinished one can be saved.
  await save([
    { ...points, questionIds: [question] },
    { minPoints: 1, maxPoints: null, heading: "  " },
    { minPoints: 4, maxPoints: 4, heading: " Tajweed " },
  ]);
  expect((await admin("GET", path)).sections[1].slots).toEqual([
    expect.objectContaining({ questions: [expect.anything()] }),
    { id: expect.any(String), minPoints: 1, maxPoints: null, heading: "" },
    { id: expect.any(String), minPoints: 4, maxPoints: 4, heading: "Tajweed" },
  ]);
  expect((await check()).problems).toEqual([
    { code: "slot_without_heading", section: 2, slot: 2 },
    { code: "slot_without_points", section: 2, slot: 2 },
    { code: "minimum_not_below_maximum", section: 2, slot: 3 },
  ]);
  await admin("POST", `${path}/create`, undefined, 409);
  await save([{ ...points, heading: "x".repeat(201) }], 400);

  // They need no question, so only the first slot has nothing to spare.
  await save([
    { ...points, questionIds: [question] },
    { ...points, heading: "Tajweed" },
  ]);
  expect(await check()).toEqual({
    problems: [],
    warnings: [{ code: "no_reroll_questions", section: 2, slot: 1 }],
  });
  await admin("POST", `${path}/create`, undefined, 200);

  // They also count towards the most slots a section can have.
  await save(Array(101).fill({ ...points, heading: "Tajweed" }), 400);
});

test("a number slot needs its number and a range, but no questions", async () => {
  const { id: classId } = await admin("POST", "/classes", { name: "11-C" });
  const { id } = await admin("POST", "/exams", { title: "Numbers" });
  const path = `/exams/${id}`;
  const slot = {
    minPoints: 0,
    maxPoints: 4,
    numberText: "Read page {sayı}",
    minNumber: 1,
    maxNumber: 604,
  };
  const save = (slots: object[], status = 200) =>
    admin(
      "PUT",
      path,
      { title: "Numbers", classIds: [classId], sections: [{ title: "x", slots }] },
      status,
    );
  const check = () => admin("GET", `${path}/check`);

  // An unfinished one can be saved.
  const unfinished = [
    { ...slot, numberText: "", minNumber: null, maxNumber: null },
    { ...slot, numberText: "Read a page", minNumber: 5, maxNumber: 5 },
  ];
  await save(unfinished);
  expect((await admin("GET", path)).sections[0].slots).toEqual(
    unfinished.map((row) => ({ id: expect.any(String), ...row })),
  );
  expect((await check()).problems).toEqual([
    { code: "slot_without_number", section: 1, slot: 1 },
    { code: "slot_without_range", section: 1, slot: 1 },
    { code: "slot_without_number", section: 1, slot: 2 },
    { code: "slot_without_range", section: 1, slot: 2 },
  ]);
  await admin("POST", `${path}/create`, undefined, 409);
  await save([{ ...slot, minNumber: -1 }], 400);
  await save([{ ...slot, maxNumber: 1.5 }], 400);

  await save([slot]);
  expect(await check()).toEqual({ problems: [], warnings: [] });
  await admin("POST", `${path}/create`, undefined, 200);
});

test("an exam's rule sets every minimum once it's created", async () => {
  const { id: classId } = await admin("POST", "/classes", { name: "11-D" });
  const { id: setId } = await admin("POST", "/question-sets", {
    questions: [{ text: "x" }, { text: "y" }],
  });
  const slot = (minPoints: number, maxPoints: number) => ({
    minPoints,
    maxPoints,
    heading: "x",
  });
  const minimums = async (id: string) =>
    (await admin("GET", `/exams/${id}`)).sections[0].slots.flatMap((row: any) =>
      (row.linkedPoints ?? [row]).map((points: any) => points.minPoints),
    );
  for (const [rule, expected] of [
    [{ hasMinimums: true, minimumPercent: 50 }, [5, 1, 2, 2.5]],
    [{ hasMinimums: true, minimumPercent: null }, [1, 2, 1, 0]],
    [{ hasMinimums: false, minimumPercent: 50 }, [0, 0, 0, 0]],
  ] as const) {
    const { id } = await admin("POST", "/exams", { title: "Minimums" });
    expect(await admin("GET", `/exams/${id}`)).toMatchObject({
      hasMinimums: false,
      minimumPercent: null,
    });
    await admin("PUT", `/exams/${id}`, {
      title: "Minimums",
      classIds: [classId],
      ...rule,
      sections: [
        {
          title: "x",
          slots: [
            slot(1, 10),
            slot(2, 2.5),
            { linkedPoints: [{ minPoints: 1, maxPoints: 4 }, ...upTo(5)], setIds: [setId] },
          ],
        },
      ],
    });
    // The draft keeps what was typed in, for when the rule changes back.
    expect(await admin("GET", `/exams/${id}`)).toMatchObject(rule);
    expect(await minimums(id)).toEqual([1, 2, 1, 0]);
    await admin("POST", `/exams/${id}/create`, undefined, 200);
    expect(await minimums(id)).toEqual(expected);
  }

  // Only a minimum that counts can be in the way.
  const { id } = await admin("POST", "/exams", { title: "Too high" });
  for (const hasMinimums of [true, false]) {
    await admin("PUT", `/exams/${id}`, {
      title: "Too high",
      classIds: [classId],
      hasMinimums,
      sections: [{ title: "x", slots: [slot(5, 4)] }],
    });
    expect((await admin("GET", `/exams/${id}/check`)).problems).toEqual(
      hasMinimums
        ? [{ code: "minimum_not_below_maximum", section: 1, slot: 1 }]
        : [],
    );
  }
  for (const minimumPercent of [0, 100, 12.5]) {
    const body = { title: "x", classIds: [], sections: [], minimumPercent };
    await admin("PUT", `/exams/${id}`, body, 400);
  }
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

test("an exam that was run can't be deleted, nor its student", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  await startAttempt(examiner, exam);
  await admin("DELETE", `/exams/${exam.examId}`, undefined, 409);
  await admin("DELETE", `/students/${exam.studentId}`, undefined, 409);
  const { id } = await admin("POST", "/exams", { title: "Unused" });
  await admin("DELETE", `/exams/${id}`);
});

test("an exam can be deleted once its attempts are", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const finished = await startAttempt(examiner, exam);
  const path = `/attempts/${finished.id}`;
  const { id: drawId } = await examiner(
    "POST",
    `${path}/slots/${finished.slotIds[0]}/draw`,
  );
  await examiner("PATCH", `${path}/draws/${drawId}`, { points: 3 });
  expect(await admin("DELETE", path, undefined, 409)).toEqual({
    error: "attempt_in_progress",
  });
  await examiner("POST", `${path}/finish`, undefined, 200);
  // Reopening leaves a record that has to go too.
  await admin("POST", `${path}/reopen`, undefined, 200);
  await examiner("POST", `${path}/finish`, undefined, 200);
  const cancelled = await startAttempt(examiner, exam);
  await examiner("POST", `/attempts/${cancelled.id}/cancel`, undefined, 200);

  expect(await examiner("DELETE", path, undefined, 403)).toEqual({
    error: "admin_only",
  });
  await admin("DELETE", path);
  await admin("GET", path, undefined, 404);
  const student = await admin("GET", `/students/${exam.studentId}`);
  expect(idsOf(student.attempts)).toEqual([cancelled.id]);
  expect(student.questions).toEqual([]);

  await admin("DELETE", `/exams/${exam.examId}`, undefined, 409);
  await admin("DELETE", `/attempts/${cancelled.id}`);
  await admin("DELETE", `/exams/${exam.examId}`);
  await admin("GET", `/students/${exam.studentId}`);
});

test("deletes all of an exam's results, but nothing unfinished or of another exam", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const other = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const cancel = (id: string) =>
    examiner("POST", `/attempts/${id}/cancel`, undefined, 200);
  const finished = await startAttempt(examiner, exam);
  const path = `/attempts/${finished.id}`;
  const { id: drawId } = await examiner(
    "POST",
    `${path}/slots/${finished.slotIds[0]}/draw`,
  );
  await examiner("PATCH", `${path}/draws/${drawId}`, { points: 3 });
  await examiner("POST", `${path}/finish`, undefined, 200);
  const cancelled = await startAttempt(examiner, exam);
  await cancel(cancelled.id);
  const open = await startAttempt(examiner, exam);
  const elsewhere = await startAttempt(examiner, other);
  await cancel(elsewhere.id);

  // Finished after the admin was asked, so it isn't in the request.
  const newer = await startAttempt(examiner, exam);
  await cancel(newer.id);

  const remove = (ids: string[]) =>
    admin("POST", `/exams/${exam.examId}/delete-attempts`, { ids }, 200);
  const { ids } = await remove(
    [finished, cancelled, open, elsewhere].map(({ id }) => id),
  );
  expect(ids.toSorted()).toEqual([finished.id, cancelled.id].toSorted());
  expect(idsOf(await admin("GET", `/attempts?examId=${exam.examId}`))).toEqual([
    newer.id,
    open.id,
  ]);
  await admin("GET", `/attempts/${elsewhere.id}`);
  await admin("DELETE", `/exams/${exam.examId}`, undefined, 409);

  await cancel(open.id);
  await remove([open.id, newer.id]);
  await admin("DELETE", `/exams/${exam.examId}`);
});

test("a copied exam is a draft of its own with the same structure", async () => {
  const questionIds = await addQuestions(admin, null, [{}, {}]);
  const { id: setId } = await admin("POST", "/question-sets", {
    questions: [{ text: "x" }, { text: "y" }],
  });
  const { examId, studentId } = await createExamWithSets(admin, [
    { minPoints: 1, maxPoints: 4, questionIds },
    { linkedPoints: upTo(2, 3), setIds: [setId] },
    { minPoints: 0, maxPoints: 2, heading: "Tajweed" },
    {
      minPoints: 0,
      maxPoints: 2,
      numberText: "Page {sayı}",
      minNumber: 1,
      maxNumber: 9,
    },
  ]);
  const attempt = await startAttempt(examiner, { examId, studentId });
  await admin("PUT", `/exams/${examId}/archived`, { archived: true });
  // An archived question comes along, so that the admin sees what's missing.
  await admin("PUT", `/questions/${questionIds[0]}/archived`, {
    archived: true,
  });

  // IDs differ, but not those of the questions and sets.
  const structure = ({ classIds, hasMinimums, minimumPercent, sections }: any) => ({
    classIds,
    hasMinimums,
    minimumPercent,
    sections: sections.map(({ title, slots }: any) => ({
      title,
      slots: slots.map(({ id: _id, ...slot }: any) => slot),
    })),
  });
  const source = await admin("GET", `/exams/${examId}`);
  const { id } = await admin("POST", `/exams/${examId}/copy`, {
    title: "Next term",
  });
  const copy = await admin("GET", `/exams/${id}`);
  expect(copy).toMatchObject({
    title: "Next term",
    status: "draft",
    archivedAt: null,
  });
  expect(structure(copy)).toEqual(structure(source));
  expect(await admin("GET", `/attempts?examId=${id}`)).toEqual([]);

  // Changing the copy leaves the old exam and its attempt alone.
  await admin("PUT", `/exams/${id}`, {
    title: "Next term",
    classIds: [],
    sections: [],
  });
  expect(await admin("GET", `/exams/${examId}`)).toEqual(source);
  await admin("GET", `/attempts/${attempt.id}`);
  await admin("POST", `/exams/${examId}/copy`, { title: " " }, 400);
});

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
