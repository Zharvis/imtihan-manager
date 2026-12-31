import { afterAll, beforeAll, expect, test } from "vitest";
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
let otherExaminer: Client;

beforeAll(async () => {
  app = await createTestApp();
  const org = await app.createOrgWithOwner("School");
  admin = createClient(app, org.cookie);
  const addExaminer = async () =>
    createClient(app, (await app.addMember(org.organizationId)).cookie);
  examiner = await addExaminer();
  otherExaminer = await addExaminer();
}, 30_000);
afterAll(() => app?.close());

const planets = {
  text: "How many planets are there?",
  modelAnswer: "Eight",
  criteria: [
    { kind: "yes_no" as const, label: "Right number" },
    {
      kind: "count" as const,
      label: "Lists the planets",
      weight: 3,
      maxCount: 8,
    },
  ],
};

const drawInto = async (call: Client, attemptId: string, slotId: string) =>
  (await call("POST", `/attempts/${attemptId}/slots/${slotId}/draw`))
    .id as string;

const post = (call: Client, path: string, status = 200) =>
  call("POST", path, undefined, status);

test("scores a question by its criteria, and refuses an override", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 4, questions: [planets] },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  const path = `/attempts/${id}/draws/${drawId}`;
  const attempt = await examiner("GET", `/attempts/${id}`);
  const { draw } = attempt.sections[0].slots[0];
  expect(draw).toMatchObject({ modelAnswer: "Eight", points: null });
  const [number, list] = draw.criteria.map((c: { id: string }) => c.id);

  expect(
    await examiner("PATCH", path, { marks: { [number]: 1 } }),
  ).toMatchObject({ points: null });
  expect(
    await examiner("PATCH", path, { marks: { [list]: 4 }, note: "Good" }),
  ).toMatchObject({
    marks: { [number]: 1, [list]: 4 },
    points: 2.5,
    note: "Good",
  });

  for (const body of [
    { points: 4 },
    { marks: { [list]: 9 } },
    { marks: { [number]: 0.5 } },
    { marks: { [exam.examId]: 1 } },
    {},
  ]) {
    await examiner("PATCH", path, body, 400);
  }
  expect(
    await examiner("PATCH", path, { marks: { [number]: null } }),
  ).toMatchObject({ marks: { [list]: 4 }, points: null });
});

test("without criteria, takes half points up to the maximum", async () => {
  const exam = await createExam(admin, [{ maxPoints: 2.5, questions: [{}] }]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  const path = `/attempts/${id}/draws/${drawId}`;
  for (const points of [-0.5, 0.25, 3]) {
    await examiner("PATCH", path, { points }, 400);
  }
  await examiner("PATCH", path, { marks: {} }, 400);
  for (const points of [0, 1.5, 2.5, null]) {
    expect(await examiner("PATCH", path, { points })).toMatchObject({ points });
  }
});

test("spreads points over the slot's range", async () => {
  const exam = await createExam(admin, [
    {
      minPoints: 5,
      maxPoints: 10,
      questions: [{ criteria: [{ kind: "scale", label: "Fluency" }] }],
    },
    { minPoints: 5, maxPoints: 10, questions: [{}] },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const scored = await drawInto(examiner, id, slotIds[0]!);
  const manual = await drawInto(examiner, id, slotIds[1]!);
  const load = () => examiner("GET", `/attempts/${id}`);
  const range = { minPoints: 5, maxPoints: 10 };
  // The minimum isn't given until there's a score.
  const drawn = await load();
  expect(drawn).toMatchObject({ points: 0, maxPoints: 20 });
  expect(drawn.sections[0].slots).toMatchObject([
    { ...range, draw: { ...range, points: null } },
    { ...range, draw: { ...range, points: null } },
  ]);
  await post(examiner, `/attempts/${id}/finish`, 409);

  const { criteria } = drawn.sections[0].slots[0].draw;
  for (const [mark, points] of [
    [100, 10],
    [50, 7.5],
    [0, 5],
  ]) {
    const marks = { [criteria[0].id]: mark };
    expect(
      await examiner("PATCH", `/attempts/${id}/draws/${scored}`, { marks }),
    ).toMatchObject({ points });
  }
  const path = `/attempts/${id}/draws/${manual}`;
  for (const points of [0, 4.5, 5.25, 10.5]) {
    expect(await examiner("PATCH", path, { points }, 400)).toEqual({
      error: "invalid_score",
    });
  }
  for (const points of [10, null, 5]) {
    expect(await examiner("PATCH", path, { points })).toMatchObject({ points });
  }
  await post(examiner, `/attempts/${id}/finish`);
  expect(await load()).toMatchObject({ points: 10, maxPoints: 20 });
  // Percentages stay a share of the maximum.
  const { questions } = await examiner("GET", `/students/${exam.studentId}`);
  expect(questions).toHaveLength(2);
  for (const question of questions) {
    expect(question).toMatchObject({
      averagePercent: 50,
      lastPoints: 5,
      lastMaxPoints: 10,
    });
  }
});

test("never repeats a question within an attempt, and says when none are left", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 1, questions: [{}, {}, {}, {}] },
  ]);
  // An archived question is never drawn.
  await admin("PUT", `/questions/${exam.questionIds[0]![3]}/archived`, {
    archived: true,
  });
  const { id, slotIds } = await startAttempt(examiner, exam);
  let drawId = await drawInto(examiner, id, slotIds[0]!);
  expect(
    await post(examiner, `/attempts/${id}/slots/${slotIds[0]}/draw`, 409),
  ).toEqual({ error: "already_drawn" });

  await examiner("PATCH", `/attempts/${id}/draws/${drawId}`, { points: 1 });
  for (let reroll = 0; reroll < 2; reroll++) {
    const previous = drawId;
    drawId = (await post(examiner, `/attempts/${id}/draws/${drawId}/reroll`, 201))
      .id;
    await post(examiner, `/attempts/${id}/draws/${previous}/reroll`, 409);
    await examiner(
      "PATCH",
      `/attempts/${id}/draws/${previous}`,
      { points: 1 },
      409,
    );
  }
  expect(
    await post(examiner, `/attempts/${id}/draws/${drawId}/reroll`, 409),
  ).toEqual({ error: "no_questions_left" });

  const [slot] = (await examiner("GET", `/attempts/${id}`)).sections[0].slots;
  // The failed reroll leaves the last question in place.
  expect(slot.draw).toMatchObject({ id: drawId, status: "open" });
  expect(slot.discardedDraws).toHaveLength(2);
  const texts = [slot.draw, ...slot.discardedDraws].map((d) => d.questionText);
  expect(texts.toSorted()).toEqual(["Question 1", "Question 2", "Question 3"]);
  for (const draw of slot.discardedDraws) {
    expect(draw).toMatchObject({ status: "rerolled", points: null });
  }
});

test("draws at random", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 1, questions: Array.from({ length: 5 }, () => ({})) },
  ]);
  const first = new Set<string>();
  for (let run = 0; run < 25; run++) {
    const { id, slotIds } = await startAttempt(examiner, exam);
    await drawInto(examiner, id, slotIds[0]!);
    const attempt = await examiner("GET", `/attempts/${id}`);
    first.add(attempt.sections[0].slots[0].draw.questionText);
  }
  expect(first.size).toBeGreaterThan(1);
});

test("two slots with the same questions get different questions", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 1, questions: [{}, {}] },
  ]);
  const { id: examId } = await admin("POST", "/exams", { title: "Twice" });
  const slot = { minPoints: 0, maxPoints: 1, questionIds: exam.questionIds[0] };
  await admin("PUT", `/exams/${examId}`, {
    title: "Twice",
    classIds: [exam.classId],
    sections: [{ title: "Only", slots: [slot, slot] }],
  });
  await post(admin, `/exams/${examId}/create`);
  const { id, slotIds } = await startAttempt(examiner, { ...exam, examId });
  for (const slotId of slotIds) await drawInto(examiner, id, slotId);
  const { slots } = (await examiner("GET", `/attempts/${id}`)).sections[0];
  expect(slots[0].draw.questionText).not.toBe(slots[1].draw.questionText);
});

test("finishing needs a score in every slot, and locks the attempt", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 4, questions: [{}] },
    { maxPoints: 6, questions: [{}] },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const finish = `/attempts/${id}/finish`;
  expect(await post(examiner, finish, 409)).toEqual({
    error: "attempt_incomplete",
  });
  const first = await drawInto(examiner, id, slotIds[0]!);
  const second = await drawInto(examiner, id, slotIds[1]!);
  await examiner("PATCH", `/attempts/${id}/draws/${first}`, { points: 3 });
  await post(examiner, finish, 409);
  // The failed finish must not have finalized the first draw.
  await examiner("PATCH", `/attempts/${id}/draws/${first}`, { points: 2.5 });
  await examiner("PATCH", `/attempts/${id}/draws/${second}`, { points: 0 });
  await post(examiner, finish);

  expect(await examiner("GET", `/attempts/${id}`)).toMatchObject({
    status: "finished",
    points: 2.5,
    maxPoints: 10,
    sections: [{ points: 2.5, maxPoints: 10 }],
  });
  await examiner("PATCH", `/attempts/${id}/draws/${first}`, { points: 4 }, 409);
  await post(examiner, `/attempts/${id}/draws/${first}/reroll`, 409);
  await post(examiner, `/attempts/${id}/cancel`, 409);
  await post(examiner, finish, 409);
});

test("only an admin can reopen, and it's recorded", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  await examiner("PATCH", `/attempts/${id}/draws/${drawId}`, { points: 1 });
  const reopen = `/attempts/${id}/reopen`;
  await post(admin, reopen, 409);
  await post(examiner, `/attempts/${id}/finish`);

  expect(await post(examiner, reopen, 403)).toEqual({ error: "admin_only" });
  await post(admin, reopen);
  const reopened = await examiner("GET", `/attempts/${id}`);
  expect(reopened).toMatchObject({
    status: "in_progress",
    finishedAt: null,
    reopenings: [{ userName: "School owner" }],
  });

  await examiner("PATCH", `/attempts/${id}/draws/${drawId}`, { points: 2 });
  await post(examiner, `/attempts/${id}/finish`);
  const finished = await examiner("GET", `/attempts/${id}`);
  expect(finished).toMatchObject({ status: "finished", points: 2 });
  expect(finished.reopenings).toHaveLength(1);
});

test("only the examiner who started an attempt can change it", async () => {
  const questions = [numberQuestion(1, 9), numberQuestion(1, 9)];
  const exam = await createExam(admin, [{ maxPoints: 4, questions }]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  const actions: [string, string, unknown?][] = [
    ["POST", `/attempts/${id}/slots/${slotIds[0]}/draw`],
    ["POST", `/attempts/${id}/draws/${drawId}/reroll`],
    ["POST", `/attempts/${id}/draws/${drawId}/replace-number`],
    ["PATCH", `/attempts/${id}/draws/${drawId}`, { points: 1 }],
    ["POST", `/attempts/${id}/finish`],
    ["POST", `/attempts/${id}/cancel`],
  ];
  await otherExaminer("GET", `/attempts/${id}`, undefined, 404);
  for (const [method, path, body] of actions) {
    await otherExaminer(method, path, body, 404);
    // An admin sees the attempt, so 403 rather than 404.
    await admin(method, path, body, 403);
  }
  await admin("GET", `/attempts/${id}`);

  const ids = async (call: Client, query = "") =>
    (await call("GET", `/attempts${query}`)).map((a: { id: string }) => a.id);
  expect(await ids(examiner)).toContain(id);
  expect(await ids(examiner, "?status=in_progress&mine=true")).toContain(id);
  expect(await ids(admin)).toContain(id);
  expect(await ids(admin, "?mine=true")).not.toContain(id);
  expect(await ids(otherExaminer)).not.toContain(id);
});

test("a student has to be in one of the exam's classes", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const { id: classId } = await admin("POST", "/classes", { name: "Other" });
  const { id: studentId } = await admin("POST", "/students", {
    firstName: "Can",
    lastName: "Demir",
    classId,
  });
  expect(
    await examiner("POST", "/attempts", { examId: exam.examId, studentId }, 409),
  ).toEqual({ error: "student_not_in_exam" });
  const students = await examiner("GET", `/exams/${exam.examId}/students`);
  expect(students).toEqual([
    expect.objectContaining({ id: exam.studentId, classId: exam.classId }),
  ]);
});

test("later edits to a question don't change old results", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 4, questions: [planets] },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  await drawInto(examiner, id, slotIds[0]!);
  const before = await examiner("GET", `/attempts/${id}`);
  await admin("PUT", `/questions/${exam.questionIds[0]![0]}`, {
    text: "Changed",
  });
  expect(await examiner("GET", `/attempts/${id}`)).toEqual(before);
});

test("the history counts every draw as seen, but only scored ones have points", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  async function run(call: Client, points: number, end: "finish" | "cancel") {
    const { id, slotIds } = await startAttempt(call, exam);
    const drawId = await drawInto(call, id, slotIds[0]!);
    await call("PATCH", `/attempts/${id}/draws/${drawId}`, { points });
    await post(call, `/attempts/${id}/${end}`);
    return id;
  }
  await run(examiner, 1, "finish");
  await run(examiner, 4, "cancel");
  await run(examiner, 2, "finish");
  await run(otherExaminer, 4, "finish");

  const path = `/students/${exam.studentId}`;
  const mine = await examiner("GET", path);
  expect(mine.attempts).toHaveLength(3);
  expect(mine.questions).toEqual([
    expect.objectContaining({
      timesSeen: 3,
      timesScored: 2,
      averagePercent: 37.5,
      lastPoints: 2,
      lastMaxPoints: 4,
    }),
  ]);
  const cancelled = mine.attempts.find(
    (a: { status: string }) => a.status === "cancelled",
  );
  expect(cancelled.points).toBeNull();

  const all = await admin("GET", path);
  expect(all.attempts).toHaveLength(4);
  expect(all.questions[0]).toMatchObject({
    timesSeen: 4,
    averagePercent: expect.closeTo(175 / 3),
    lastPoints: 4,
  });

  const { id: classId } = await admin("POST", "/classes", { name: "Moved" });
  await admin("PUT", path, { firstName: "A", lastName: "B", classId });
  expect((await examiner("GET", path)).attempts).toHaveLength(3);
});

test("a rerolled question is seen without points", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}, {}] }]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const first = await drawInto(examiner, id, slotIds[0]!);
  await examiner("PATCH", `/attempts/${id}/draws/${first}`, { points: 4 });
  const { id: second } = await post(
    examiner,
    `/attempts/${id}/draws/${first}/reroll`,
    201,
  );
  await examiner("PATCH", `/attempts/${id}/draws/${second}`, { points: 3 });
  await post(examiner, `/attempts/${id}/finish`);
  const { questions } = await examiner("GET", `/students/${exam.studentId}`);
  expect(questions).toEqual([
    expect.objectContaining({ timesSeen: 1, averagePercent: 75 }),
    expect.objectContaining({
      timesSeen: 1,
      timesScored: 0,
      averagePercent: null,
      lastPoints: null,
    }),
  ]);
});

test("an admin can take over an unfinished attempt, and it's recorded", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [{}] }]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  const takeOver = `/attempts/${id}/take-over`;
  expect(await post(examiner, takeOver, 403)).toEqual({ error: "admin_only" });

  await post(admin, takeOver);
  // Taking over one's own attempt changes and records nothing.
  await post(admin, takeOver);
  await admin("PATCH", `/attempts/${id}/draws/${drawId}`, { points: 3 });
  await examiner("GET", `/attempts/${id}`, undefined, 404);
  await post(admin, `/attempts/${id}/finish`);
  const finished = await admin("GET", `/attempts/${id}`);
  expect(finished).toMatchObject({
    points: 3,
    examinerName: "School owner",
    takeovers: [
      { userName: "School owner", previousExaminerName: "member user" },
    ],
  });
  expect(finished.takeovers).toHaveLength(1);
  expect(await post(admin, takeOver, 409)).toEqual({ error: "attempt_closed" });
});

async function createOverlap(slots: string[][]) {
  const exam = await createExam(admin, [{ maxPoints: 1, questions: [{}] }]);
  const names = [...new Set(slots.flat())];
  const ids = await addQuestions(
    admin,
    null,
    names.map((text) => ({ text })),
  );
  const { id: examId } = await admin("POST", "/exams", { title: "Overlap" });
  await admin("PUT", `/exams/${examId}`, {
    title: "Overlap",
    classIds: [exam.classId],
    sections: [
      {
        title: "Only",
        slots: slots.map((picked) => ({
          minPoints: 0,
          maxPoints: 1,
          questionIds: picked.map((name) => ids[names.indexOf(name)]),
        })),
      },
    ],
  });
  await post(admin, `/exams/${examId}/create`);
  return { ...exam, examId, idOf: (name: string) => ids[names.indexOf(name)]! };
}

test("a draw or reroll never takes another slot's last question", async () => {
  const exam = await createOverlap([["A", "B", "C"], ["A"], ["A", "B"]]);
  for (let run = 0; run < 10; run++) {
    const { id, slotIds } = await startAttempt(examiner, exam);
    const drawId = await drawInto(examiner, id, slotIds[0]!);
    // A and B are spare, but the other two slots need them.
    expect(
      await post(examiner, `/attempts/${id}/draws/${drawId}/reroll`, 409),
    ).toEqual({ error: "no_questions_left" });
    await drawInto(examiner, id, slotIds[2]!);
    await drawInto(examiner, id, slotIds[1]!);
    const { slots } = (await examiner("GET", `/attempts/${id}`)).sections[0];
    expect(
      slots.map((slot: any) => slot.draw.questionText),
    ).toEqual(["C", "A", "B"]);
  }
});

test("rerolls leave a question for a slot that is still empty", async () => {
  const exam = await createOverlap([
    ["A", "B"],
    ["A", "B", "C", "D"],
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  let drawId = await drawInto(examiner, id, slotIds[1]!);
  for (let reroll = 0; reroll < 2; reroll++) {
    drawId = (
      await post(examiner, `/attempts/${id}/draws/${drawId}/reroll`, 201)
    ).id;
  }
  // Three of the four are drawn, and the last is for the first slot.
  await post(examiner, `/attempts/${id}/draws/${drawId}/reroll`, 409);
  const [first] = (await examiner("GET", `/attempts/${id}`)).sections[0].slots;
  expect(first.draw).toBeNull();
  await drawInto(examiner, id, slotIds[0]!);
});

test("replaces only the number, without repeating one", async () => {
  const exam = await createExam(admin, [
    {
      maxPoints: 4,
      questions: [
        {
          ...numberQuestion(5, 7),
          modelAnswer: "Page {sayı} is short",
          criteria: [{ kind: "yes_no", label: "Fluent" }],
        },
      ],
    },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  const path = `/attempts/${id}/draws/${drawId}`;
  const load = async () =>
    (await examiner("GET", `/attempts/${id}`)).sections[0].slots[0];
  const { draw } = await load();
  expect(draw).toMatchObject({
    questionText: "Read page {sayı}",
    modelAnswer: "Page {sayı} is short",
    minNumber: 5,
    maxNumber: 7,
    replacedNumbers: [],
  });
  // Resuming shows the same number.
  expect((await load()).draw.number).toBe(draw.number);

  // Later draws get the new range, but this one keeps its own.
  await admin("PUT", `/questions/${exam.questionIds[0]![0]}`, {
    ...numberQuestion(100, 200, "Changed {sayı}"),
  });
  const seen = [draw.number];
  let revision = draw.revision;
  for (let replacement = 0; replacement < 2; replacement++) {
    await examiner("PATCH", path, {
      revision,
      marks: { [draw.criteria[0].id]: 1 },
      note: "Too long",
    });
    const replaced = await post(examiner, `${path}/replace-number`);
    expect(replaced).toEqual({
      id: drawId,
      revision: expect.any(Number),
      number: expect.any(Number),
      replacedNumbers: seen,
      marks: {},
      points: null,
      note: "",
    });
    seen.push(replaced.number);
    revision = replaced.revision;
    const slot = await load();
    expect(slot.draw).toEqual({ ...draw, ...replaced });
    expect(slot.discardedDraws).toEqual([]);
  }
  expect(seen.toSorted()).toEqual([5, 6, 7]);

  // With none left, nothing changes.
  await examiner("PATCH", path, {
    revision,
    marks: { [draw.criteria[0].id]: 1 },
  });
  const last = await load();
  expect(await post(examiner, `${path}/replace-number`, 409)).toEqual({
    error: "no_numbers_left",
  });
  expect(await load()).toEqual(last);
  await post(examiner, `/attempts/${id}/finish`);
  await post(examiner, `${path}/replace-number`, 409);
  expect(await load()).toEqual({
    ...last,
    draw: { ...last.draw, status: "scored" },
  });
});

test("a number question can still be rerolled, and a basic one has no number", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 1, questions: [numberQuestion(1, 2), numberQuestion(1, 2)] },
    { maxPoints: 1, questions: [{ text: "Page {sayı}" }] },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const first = await drawInto(examiner, id, slotIds[0]!);
  const basic = await drawInto(examiner, id, slotIds[1]!);
  await post(examiner, `/attempts/${id}/draws/${first}/reroll`, 201);
  expect(
    await post(examiner, `/attempts/${id}/draws/${first}/replace-number`, 409),
  ).toEqual({ error: "draw_closed" });
  await post(examiner, `/attempts/${id}/draws/${basic}/replace-number`, 404);
  const { slots } = (await examiner("GET", `/attempts/${id}`)).sections[0];
  expect(slots[0].draw.number).toBeGreaterThanOrEqual(1);
  // The replaced question keeps the number it was asked with.
  expect(slots[0].discardedDraws[0].number).toBeGreaterThanOrEqual(1);
  expect(slots[1].draw).toMatchObject({
    questionText: "Page {sayı}",
    minNumber: null,
    maxNumber: null,
    number: null,
    replacedNumbers: [],
  });
});

test("the history counts a number question once, whatever its number", async () => {
  const exam = await createExam(admin, [
    { maxPoints: 4, questions: [numberQuestion(1, 2)] },
  ]);
  for (const points of [1, 3]) {
    const { id, slotIds } = await startAttempt(examiner, exam);
    const drawId = await drawInto(examiner, id, slotIds[0]!);
    const path = `/attempts/${id}/draws/${drawId}`;
    const { revision = 0 } =
      points === 3 ? await post(examiner, `${path}/replace-number`) : {};
    await examiner("PATCH", path, { revision, points });
    await post(examiner, `/attempts/${id}/finish`);
  }
  const { questions } = await examiner("GET", `/students/${exam.studentId}`);
  expect(questions).toEqual([
    expect.objectContaining({
      text: "Read page {sayı}",
      minNumber: 1,
      maxNumber: 2,
      timesSeen: 2,
      averagePercent: 50,
      lastPoints: 3,
    }),
  ]);
});

const range = { minPoints: 0, maxPoints: 4 };
const fixed = (heading: string) => ({ ...range, heading });

test("a fixed slot is scored like a question without criteria", async () => {
  const [questionId] = (await addQuestions(admin, null, [
    { text: "Read this" },
  ])) as [string];
  const exam = await createExamWithSets(admin, [
    { ...range, questionIds: [questionId] },
    { minPoints: 1, maxPoints: 5, heading: "Tajweed {sayı}" },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const load = async () =>
    (await examiner("GET", `/attempts/${id}`)).sections[0].slots;
  expect((await load())[1]).toMatchObject({
    heading: "Tajweed {sayı}",
    draw: null,
  });
  const question = await drawInto(examiner, id, slotIds[0]!);
  const drawId = await drawInto(examiner, id, slotIds[1]!);
  const path = `/attempts/${id}/draws/${drawId}`;
  expect((await load())[1].draw).toMatchObject({
    questionText: "Tajweed {sayı}",
    modelAnswer: null,
    criteria: [],
    number: null,
    minPoints: 1,
    maxPoints: 5,
    points: null,
  });
  expect(await post(examiner, `${path}/reroll`, 409)).toEqual({
    error: "fixed_slot",
  });
  await post(examiner, `${path}/replace-number`, 404);
  await post(examiner, `/attempts/${id}/slots/${slotIds[1]}/draw`, 409);

  await examiner("PATCH", `/attempts/${id}/draws/${question}`, { points: 2 });
  await examiner("PATCH", path, { points: 0.5 }, 400);
  await post(examiner, `/attempts/${id}/finish`, 409);
  await examiner("PATCH", path, { points: 3, note: "Clear" });
  await post(examiner, `/attempts/${id}/finish`);
  await post(admin, `/attempts/${id}/reopen`);
  await post(examiner, `/attempts/${id}/finish`);
  const result = await examiner("GET", `/attempts/${id}`);
  expect(result).toMatchObject({ points: 5, maxPoints: 9 });
  expect(result.sections[0]).toMatchObject({ points: 5, maxPoints: 9 });
  expect(result.sections[0].slots[1].draw).toMatchObject({
    status: "scored",
    points: 3,
    note: "Clear",
  });

  // The history holds only questions of the bank.
  const cancelled = await startAttempt(examiner, exam);
  for (const slotId of cancelled.slotIds) {
    await drawInto(examiner, cancelled.id, slotId);
  }
  await post(examiner, `/attempts/${cancelled.id}/cancel`);
  const student = await examiner("GET", `/students/${exam.studentId}`);
  expect(student.attempts).toMatchObject([
    { status: "cancelled", points: null },
    { points: 5, maxPoints: 9 },
  ]);
  expect(student.questions).toEqual([
    expect.objectContaining({ questionId, timesSeen: 2, timesScored: 1 }),
  ]);

  await admin("DELETE", `/exams/${exam.examId}`, undefined, 409);
  await post(admin, `/students/${exam.studentId}/erase`);
  await admin("DELETE", `/exams/${exam.examId}`);
});

test("replacing a question, set or number clears only its own fixed slots", async () => {
  const questionIds = await addQuestions(admin, null, [
    numberQuestion(1, 9),
    numberQuestion(1, 9),
  ]);
  const setIds: string[] = [];
  for (const text of ["First", "Second"]) {
    const questions = [{ ...numberQuestion(1, 9), text: `${text} {sayı}` }, { text }];
    setIds.push((await admin("POST", "/question-sets", { questions })).id);
  }
  const exam = await createExamWithSets(admin, [
    fixed("Alone"),
    { ...range, questionIds },
    fixed("Of the question"),
    fixed("Also of the question"),
    { linkedPoints: upTo(4, 4), setIds },
    fixed("Of the set"),
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const load = async () =>
    (await examiner("GET", `/attempts/${id}`)).sections[0].slots;
  for (const [index, slotId] of slotIds.entries()) {
    // The set's second slot is filled with its first.
    if (index !== 5) await drawInto(examiner, id, slotId);
  }
  async function scoreAll() {
    for (const { draw } of await load()) {
      await examiner("PATCH", `/attempts/${id}/draws/${draw.id}`, {
        revision: draw.revision,
        points: 3,
        note: "Kept",
      });
    }
  }
  /** Scores everything, replaces, and gives the slots without a score. */
  async function clearedBy(index: number, action: "reroll" | "replace-number") {
    await scoreAll();
    const before = await load();
    const path = `/attempts/${id}/draws/${before[index].draw.id}`;
    await post(examiner, `${path}/${action}`, action === "reroll" ? 201 : 200);
    const after = await load();
    return after.flatMap(({ heading, draw }: any, slot: number) => {
      if (heading !== null) {
        expect(draw.id).toBe(before[slot].draw.id);
        expect(draw.questionText).toBe(heading);
      }
      if (draw.points !== null) {
        expect(draw).toEqual(before[slot].draw);
        return [];
      }
      expect(draw.note).toBe("");
      return slot;
    });
  }
  expect(await clearedBy(1, "replace-number")).toEqual([1, 2, 3]);
  expect(await clearedBy(1, "reroll")).toEqual([1, 2, 3]);
  // Whichever question of the set it is, what follows belongs to the whole set.
  expect(await clearedBy(4, "replace-number")).toEqual([4, 6]);
  expect(await clearedBy(5, "reroll")).toEqual([4, 5, 6]);

  // A refused replacement leaves the scores alone.
  await scoreAll();
  const before = await load();
  await post(examiner, `/attempts/${id}/draws/${before[1].draw.id}/reroll`, 409);
  await post(examiner, `/attempts/${id}/draws/${before[4].draw.id}/reroll`, 409);
  expect(await load()).toEqual(before);
});

test("a number slot draws a number, and only that can be replaced", async () => {
  const exam = await createExamWithSets(admin, [
    { ...range, numberText: "Read page {sayı}", minNumber: 1, maxNumber: 2 },
    fixed("Tajweed"),
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const load = async () =>
    (await examiner("GET", `/attempts/${id}`)).sections[0].slots;
  const drawId = await drawInto(examiner, id, slotIds[0]!);
  const fixedId = await drawInto(examiner, id, slotIds[1]!);
  const path = `/attempts/${id}/draws`;
  const [{ draw }] = await load();
  expect(draw).toMatchObject({
    questionText: "Read page {sayı}",
    modelAnswer: null,
    criteria: [],
    minNumber: 1,
    maxNumber: 2,
  });
  expect([1, 2]).toContain(draw.number);
  expect(await post(examiner, `${path}/${drawId}/reroll`, 409)).toEqual({
    error: "number_slot",
  });

  // The fixed slot belongs to it, so it loses its score with the number.
  await examiner("PATCH", `${path}/${fixedId}`, { points: 2 });
  await post(examiner, `${path}/${drawId}/replace-number`);
  const [replaced, cleared] = await load();
  expect(replaced.draw).toMatchObject({ id: drawId, number: 3 - draw.number });
  expect(cleared.draw).toMatchObject({ points: null, revision: 1 });
  expect(await post(examiner, `${path}/${drawId}/replace-number`, 409)).toEqual({
    error: "no_numbers_left",
  });

  for (const { draw: open } of [replaced, cleared]) {
    const { revision } = open;
    await examiner("PATCH", `${path}/${open.id}`, { revision, points: 3 });
  }
  await post(examiner, `/attempts/${id}/finish`);
  const student = await examiner("GET", `/students/${exam.studentId}`);
  expect(student.attempts).toMatchObject([{ points: 6, maxPoints: 8 }]);
  expect(student.questions).toEqual([]);
});

test("number slots with the same text repeat a number only when they must", async () => {
  const slot = { ...range, numberText: "Read page {sayı}", minNumber: 1, maxNumber: 4 };
  const exam = await createExamWithSets(admin, [
    slot,
    slot,
    { ...slot, minNumber: 3 },
    { ...slot, minNumber: 1, maxNumber: 2 },
    { ...slot, minNumber: 1, maxNumber: 2, numberText: "Recite verse {sayı}" },
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  const numbers = async () =>
    (await examiner("GET", `/attempts/${id}`)).sections[0].slots.map(
      ({ draw }: any) => draw?.number,
    );
  // The narrow ranges first, so that every slot can still get its own.
  const drawIds: string[] = [];
  for (const index of [3, 2, 0, 1]) {
    drawIds[index] = await drawInto(examiner, id, slotIds[index]!);
  }
  expect((await numbers()).slice(0, 4).toSorted()).toEqual([1, 2, 3, 4]);

  // All four are taken, so a replacement repeats another slot's, not its own.
  const [before] = await numbers();
  await post(examiner, `/attempts/${id}/draws/${drawIds[0]}/replace-number`);
  expect((await numbers())[0]).not.toBe(before);
  // Another text is another question.
  await drawInto(examiner, id, slotIds[4]!);
  expect([1, 2]).toContain((await numbers())[4]);
});

test("a number slot repeats a number once its range has none left", async () => {
  const slot = { ...range, numberText: "Read page {sayı}", minNumber: 1, maxNumber: 2 };
  const exam = await createExamWithSets(admin, [slot, slot, slot]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  for (const slotId of slotIds) await drawInto(examiner, id, slotId);
  const { sections } = await examiner("GET", `/attempts/${id}`);
  const numbers = sections[0].slots.map(({ draw }: any) => draw.number);
  expect(numbers.slice(0, 2).toSorted()).toEqual([1, 2]);
  expect([1, 2]).toContain(numbers[2]);
});

test("refuses a score meant for what was asked before a replacement", async () => {
  const setIds: string[] = [];
  for (const text of ["First", "Second"]) {
    const questions = [{ text }, { text: `${text} again` }];
    setIds.push((await admin("POST", "/question-sets", { questions })).id);
  }
  const exam = await createExamWithSets(admin, [
    {
      ...range,
      questionIds: await addQuestions(admin, null, [
        numberQuestion(1, 9),
        numberQuestion(1, 9),
      ]),
    },
    fixed("Of the question"),
    { linkedPoints: upTo(4, 4), setIds },
    fixed("Of the set"),
  ]);
  const { id, slotIds } = await startAttempt(examiner, exam);
  for (const index of [0, 1, 2, 4]) {
    await drawInto(examiner, id, slotIds[index]!);
  }
  const load = async () =>
    (await examiner("GET", `/attempts/${id}`)).sections[0].slots;
  const score = (
    { id: drawId, revision }: { id: string; revision: number },
    status = 200,
  ) =>
    examiner(
      "PATCH",
      `/attempts/${id}/draws/${drawId}`,
      { revision, points: 2, note: "Heard" },
      status,
    );
  for (const [replaced, action, changed] of [
    [0, "replace-number", [0, 1]],
    [0, "reroll", [1]],
    [3, "reroll", [4]],
  ] as const) {
    const before = await load();
    const path = `/attempts/${id}/draws/${before[replaced].draw.id}`;
    await post(examiner, `${path}/${action}`, action === "reroll" ? 201 : 200);
    const after = await load();
    for (const index of changed) {
      expect(await score(before[index].draw, 409)).toEqual({
        error: "draw_changed",
      });
      expect((await load())[index].draw).toEqual(after[index].draw);
      await score(after[index].draw);
    }
  }

  // A client that doesn't know about replacements can score until there is one.
  const slots = await load();
  await examiner("PATCH", `/attempts/${id}/draws/${slots[0].draw.id}`, {
    points: 1,
  });
  await examiner(
    "PATCH",
    `/attempts/${id}/draws/${slots[1].draw.id}`,
    { points: 1 },
    409,
  );
  await examiner(
    "PATCH",
    `/attempts/${id}/draws/${slots[0].draw.id}`,
    { revision: 0 },
    400,
  );
});

test("a fixed slot doesn't keep a question from being archived", async () => {
  const [kept, spare] = (await addQuestions(admin, null, [{}, {}])) as [
    string,
    string,
  ];
  await createExamWithSets(admin, [
    { ...range, questionIds: [kept, spare] },
    fixed("Tajweed"),
  ]);
  await admin("PUT", `/questions/${spare}/archived`, { archived: true });
  await admin("PUT", `/questions/${kept}/archived`, { archived: true }, 409);
});

test("admins see how many students finished each exam", async () => {
  const exam = await createExam(admin, [{ maxPoints: 4, questions: [planets] }]);
  await admin("POST", "/students", {
    firstName: "Can",
    lastName: "Demir",
    classId: exam.classId,
  });
  const progress = async () =>
    (await admin("GET", "/exams/progress")).find(
      ({ id }: { id: string }) => id === exam.examId,
    );
  expect(await progress()).toMatchObject({ students: 2, finished: 0 });

  // Two examiners, one student: that is still one student done.
  for (const call of [examiner, otherExaminer]) {
    const { id, slotIds } = await startAttempt(call, exam);
    const drawId = await drawInto(call, id, slotIds[0]!);
    const { draw } = (await call("GET", `/attempts/${id}`)).sections[0].slots[0];
    await call("PATCH", `/attempts/${id}/draws/${drawId}`, {
      marks: Object.fromEntries(
        draw.criteria.map((criterion: { id: string }) => [criterion.id, 1]),
      ),
    });
    await post(call, `/attempts/${id}/finish`);
  }
  expect(await progress()).toMatchObject({ students: 2, finished: 1 });
  await admin("PUT", `/students/${exam.studentId}/archived`, { archived: true });
  expect(await progress()).toMatchObject({ students: 1, finished: 0 });
  await examiner("GET", "/exams/progress", undefined, 403);
});

test("lists one exam's attempts, and only the examiner's own", async () => {
  const [exam, other] = [
    await createExam(admin, [{ maxPoints: 4, questions: [planets] }]),
    await createExam(admin, [{ maxPoints: 4, questions: [planets] }]),
  ];
  const { id } = await startAttempt(examiner, exam);
  await startAttempt(examiner, other);
  const list = async (call: Client) =>
    (await call("GET", `/attempts?examId=${exam.examId}`)).map(
      (row: { id: string }) => row.id,
    );
  expect(await list(examiner)).toEqual([id]);
  expect(await list(admin)).toEqual([id]);
  expect(await list(otherExaminer)).toEqual([]);
});
