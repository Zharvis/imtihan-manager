import { afterAll, beforeAll, expect, test } from "vitest";
import {
  addQuestions,
  createClient,
  createExamWithSets,
  numberQuestion,
  startAttempt,
  upTo,
  type Client,
} from "../helpers/exam.js";
import { createTestApp, type TestApp } from "../helpers/test-db.js";

let app: TestApp;
let admin: Client;

beforeAll(async () => {
  app = await createTestApp();
}, 30_000);
afterAll(() => app?.close());

let orgs = 0;
/** An organization per test, so the lists hold only its own rows. */
async function freshAdmin() {
  const org = await app.createOrgWithOwner(`Sets${orgs++}`);
  admin = createClient(app, org.cookie);
  return org;
}

const content = (...texts: string[]) => ({
  questions: texts.map((text) => ({ text })),
});
const addSet = async (...texts: string[]): Promise<string> =>
  (await admin("POST", "/question-sets", content(...texts))).id;
const addSets = async (names: string[]) => {
  const ids: string[] = [];
  for (const name of names) ids.push(await addSet(`${name}1`, `${name}2`));
  return ids;
};

const slotsOf = (attempt: any) =>
  attempt.sections.flatMap((section: any) => section.slots);

test("a set keeps its questions in order, apart from the bank's own", async () => {
  await freshAdmin();
  const { id: placeId } = await admin("POST", "/places", {
    name: "Tecvid",
    parentId: null,
  });
  const { id } = await admin("POST", "/question-sets", {
    placeId,
    title: " İhlas ",
    questions: [
      { text: "Read", modelAnswer: "…" },
      { text: "Translate", criteria: [{ kind: "yes_no", label: "Right" }] },
    ],
  });
  expect(await admin("GET", `/question-sets/${id}`)).toMatchObject({
    placeId,
    title: "İhlas",
    questions: [
      { text: "Read", modelAnswer: "…", criteria: [] },
      { text: "Translate", criteria: [{ label: "Right", weight: 1 }] },
    ],
  });
  expect(await admin("GET", "/question-sets")).toMatchObject([
    { id, questions: [{ text: "Read" }, { text: "Translate" }] },
  ]);
  expect(await admin("GET", "/questions")).toEqual([]);
  expect(await admin("GET", "/places")).toMatchObject([
    { questionCount: 0, setCount: 1 },
  ]);
  const { questions } = await admin("GET", `/question-sets/${id}`);
  const inner = `/questions/${questions[0].id}`;
  await admin("GET", inner, undefined, 404);
  await admin("PUT", inner, { text: "x" }, 404);
  await admin("PUT", `${inner}/archived`, { archived: true }, 404);
  await admin("DELETE", inner, undefined, 404);
  await admin("POST", "/questions/move", { ids: [questions[0].id], placeId }, 400);

  await admin("POST", "/question-sets", content("alone"), 400);
  await admin("POST", "/question-sets", content(...Array(21).fill("x")), 400);
});

test("editing keeps, reorders, adds and removes questions", async () => {
  await freshAdmin();
  const id = await addSet("a", "b", "c");
  const { questions } = await admin("GET", `/question-sets/${id}`);
  const [a, b, c] = questions;
  await admin("PUT", `/question-sets/${id}`, {
    questions: [{ id: c.id, text: "c!" }, { text: "new" }, { id: a.id, text: "a" }],
  });
  const edited = await admin("GET", `/question-sets/${id}`);
  expect(edited.questions.map((row: any) => row.text)).toEqual(["c!", "new", "a"]);
  expect(edited.questions[0].id).toBe(c.id);
  expect(edited.questions[2].id).toBe(a.id);

  // Neither a removed question, one of another set, nor the same one twice.
  const other = await admin("GET", `/question-sets/${await addSet("x", "y")}`);
  for (const ids of [
    [a.id, b.id],
    [a.id, other.questions[0].id],
    [a.id, a.id],
  ]) {
    const body = { questions: ids.map((questionId) => ({ id: questionId, text: "z" })) };
    await admin("PUT", `/question-sets/${id}`, body, 400);
  }
});

test("moves with questions, and up when its place is deleted", async () => {
  await freshAdmin();
  const field = await admin("POST", "/places", { name: "F", parentId: null });
  const course = await admin("POST", "/places", { name: "C", parentId: field.id });
  const { id: questionId } = await admin("POST", "/questions", { text: "q" });
  const setId = await addSet("a", "b");
  await admin(
    "POST",
    "/questions/move",
    { ids: [questionId], setIds: [setId], placeId: course.id },
    200,
  );
  await admin("DELETE", `/places/${course.id}`);
  expect(await admin("GET", "/question-sets")).toMatchObject([
    { placeId: field.id },
  ]);
  expect(await admin("GET", "/questions")).toMatchObject([
    { placeId: field.id },
  ]);
  await admin("POST", "/questions/move", { placeId: null }, 400);
});

test("adds sets in bulk to one place, and skips known ones", async () => {
  await freshAdmin();
  const rows = (...sets: string[][]) =>
    sets.map((texts) => ({ questions: texts.map((text) => ({ text })) }));
  const place = { field: "Din", course: "Kur'an" };
  const body = {
    sets: rows(["a", "b"], ["a", "c"], [" A ", "B"], ["b", "a"]).map((set) => ({
      ...place,
      ...set,
    })),
  };
  expect(await admin("POST", "/question-sets/bulk", body)).toEqual({
    added: 3,
    skipped: 1,
    createdPlaces: [["Din"], ["Din", "Kur'an"]],
  });
  expect(await admin("POST", "/question-sets/bulk", body)).toEqual({
    added: 0,
    skipped: 4,
    createdPlaces: [],
  });
  const texts = (await admin("GET", "/question-sets")).map((set: any) =>
    set.questions.map((question: any) => question.text).join(""),
  );
  expect(texts).toEqual(["ab", "ac", "ba"]);
  // The same set somewhere else is new, and doesn't hide single questions.
  expect(
    await admin("POST", "/question-sets/bulk", { sets: rows(["a", "b"]) }),
  ).toMatchObject({ added: 1 });
  expect(
    await admin("POST", "/questions/bulk", { questions: [{ text: "a" }] }),
  ).toMatchObject({ added: 1 });

  await admin("POST", "/question-sets/bulk", { sets: rows(["a"]) }, 400);
  const [homeless] = rows(["a", "b"]);
  await admin(
    "POST",
    "/question-sets/bulk",
    { sets: [{ ...homeless, course: "Kur'an" }] },
    400,
  );
  const many = Array.from({ length: 501 }, (_, n) => [`${n}`, "x"]);
  await admin("POST", "/question-sets/bulk", { sets: rows(...many) }, 400);
});

test("a draw fills all linked slots with one set, in order", async () => {
  await freshAdmin();
  const setIds = await addSets(["a", "b"]);
  const { id: loose } = await admin("POST", "/questions", { text: "loose" });
  const exam = await createExamWithSets(admin, [
    { minPoints: 0, maxPoints: 1, questionIds: [loose] },
    {
      linkedPoints: [
        { minPoints: 1, maxPoints: 2 },
        { minPoints: 0, maxPoints: 3 },
      ],
      setIds,
    },
  ]);
  const { id, slotIds } = await startAttempt(admin, exam);

  // From any of them.
  await admin("POST", `/attempts/${id}/slots/${slotIds[2]}/draw`);
  await admin("POST", `/attempts/${id}/slots/${slotIds[1]}/draw`, undefined, 409);
  let slots = slotsOf(await admin("GET", `/attempts/${id}`));
  expect(slots[0].draw).toBeNull();
  const name = slots[1].draw.questionText[0];
  expect(slots.slice(1).map(({ draw }: any) => draw)).toMatchObject([
    { questionText: `${name}1`, setTitle: `${name}1`, minPoints: 1, maxPoints: 2 },
    { questionText: `${name}2`, setTitle: `${name}1`, minPoints: 0, maxPoints: 3 },
  ]);

  // Replacing one replaces both, and takes their points.
  await admin("PATCH", `/attempts/${id}/draws/${slots[1].draw.id}`, { points: 2 });
  await admin("POST", `/attempts/${id}/draws/${slots[2].draw.id}/reroll`);
  slots = slotsOf(await admin("GET", `/attempts/${id}`));
  const other = name === "a" ? "b" : "a";
  for (const [index, slot] of slots.slice(1).entries()) {
    expect(slot.draw).toMatchObject({
      questionText: `${other}${index + 1}`,
      points: null,
    });
    expect(slot.discardedDraws).toMatchObject([
      { questionText: `${name}${index + 1}`, status: "rerolled", points: null },
    ]);
  }
  // Both were seen, so there's none left.
  expect(
    await admin(
      "POST",
      `/attempts/${id}/draws/${slots[1].draw.id}/reroll`,
      undefined,
      409,
    ),
  ).toMatchObject({ error: "no_sets_left" });

  await admin("POST", `/attempts/${id}/slots/${slotIds[0]}/draw`);
  for (const { draw } of slotsOf(await admin("GET", `/attempts/${id}`))) {
    await admin("PATCH", `/attempts/${id}/draws/${draw.id}`, {
      points: draw.maxPoints,
    });
  }
  await admin("POST", `/attempts/${id}/finish`, undefined, 200);
  expect(await admin("GET", `/attempts/${id}`)).toMatchObject({
    points: 6,
    maxPoints: 6,
  });

  const { questions } = await admin("GET", `/students/${exam.studentId}`);
  expect(questions).toHaveLength(5);
  const rows = questions.filter((row: any) => row.setTitle);
  expect(rows.map((row: any) => row.text)).toEqual([
    `${other}1`,
    `${other}2`,
    `${name}1`,
    `${name}2`,
  ]);
  expect(rows[1]).toMatchObject({ setTitle: `${other}1`, lastPoints: 3 });
  expect(rows[3]).toMatchObject({ timesSeen: 1, lastPoints: null });
});

test("a renamed set and edited questions don't change old results", async () => {
  await freshAdmin();
  const { id: setId } = await admin("POST", "/question-sets", {
    title: "Old",
    ...content("a", "b"),
  });
  const exam = await createExamWithSets(admin, [
    { linkedPoints: upTo(1, 1), setIds: [setId] },
  ]);
  const { id, slotIds } = await startAttempt(admin, exam);
  await admin("POST", `/attempts/${id}/slots/${slotIds[0]}/draw`);
  const { questions } = await admin("GET", `/question-sets/${setId}`);
  await admin("PUT", `/question-sets/${setId}`, {
    title: "New",
    questions: questions.map((row: any) => ({ id: row.id, text: `${row.text}!` })),
  });
  expect(slotsOf(await admin("GET", `/attempts/${id}`))).toMatchObject([
    { draw: { setTitle: "Old", questionText: "a" } },
    { draw: { setTitle: "Old", questionText: "b" } },
  ]);
});

test("two places for the same sets get different ones", async () => {
  await freshAdmin();
  const setIds = await addSets(["a", "b"]);
  const slot = { linkedPoints: upTo(1, 1), setIds };
  const exam = await createExamWithSets(admin, [slot, slot]);
  for (let run = 0; run < 5; run++) {
    const { id, slotIds } = await startAttempt(admin, exam);
    const { id: drawId } = await admin(
      "POST",
      `/attempts/${id}/slots/${slotIds[2]}/draw`,
    );
    // The other one is needed for the first two slots.
    await admin("POST", `/attempts/${id}/draws/${drawId}/reroll`, undefined, 409);
    await admin("POST", `/attempts/${id}/slots/${slotIds[0]}/draw`);
    const texts = slotsOf(await admin("GET", `/attempts/${id}`)).map(
      ({ draw }: any) => draw.questionText,
    );
    expect([...texts].sort()).toEqual(["a1", "a2", "b1", "b2"]);
  }
});

test("creating an exam needs sets that fit, and enough of them", async () => {
  await freshAdmin();
  const [a, b] = (await addSets(["a", "b"])) as [string, string];
  const long = await addSet("l1", "l2", "l3");
  const { id } = await admin("POST", "/exams", { title: "Draft" });
  const { id: classId } = await admin("POST", "/classes", { name: "9-A" });
  const save = (...slots: unknown[]) =>
    admin("PUT", `/exams/${id}`, {
      title: "Draft",
      classIds: [classId],
      sections: [{ title: "x", slots }],
    });
  const check = () => admin("GET", `/exams/${id}/check`);
  const { id: single } = await admin("POST", "/questions", { text: "q" });
  const first = { minPoints: 0, maxPoints: 1, questionIds: [single] };

  await save(first, { linkedPoints: upTo(1, null), setIds: [] });
  expect((await check()).problems).toEqual([
    { code: "slot_without_points", section: 1, slot: 3 },
    { code: "links_without_sets", section: 1, slot: 2, length: 2 },
  ]);
  await save(first, { linkedPoints: upTo(1, 1), setIds: [a, b, long] });
  expect((await check()).problems).toEqual([
    { code: "sets_dont_fit", section: 1, slot: 2, length: 2, sets: ["l1"] },
  ]);
  // Archiving doesn't help, because it could come back.
  await admin("PUT", `/question-sets/${long}/archived`, { archived: true });
  await admin("POST", `/exams/${id}/create`, undefined, 409);

  const ranged = [
    { minPoints: 0.5, maxPoints: 1 },
    { minPoints: 2, maxPoints: 2 },
  ];
  await save({ linkedPoints: ranged, setIds: [a] });
  expect((await check()).problems).toEqual([
    { code: "minimum_not_below_maximum", section: 1, slot: 2 },
  ]);
  expect((await admin("GET", `/exams/${id}`)).sections[0].slots).toMatchObject([
    { linkedPoints: ranged },
  ]);

  const links = { linkedPoints: upTo(1, 1), setIds: [a] };
  await save(links, links);
  expect((await check()).problems).toEqual([
    {
      code: "too_few_sets",
      links: [
        { section: 1, slot: 1, length: 2 },
        { section: 1, slot: 3, length: 2 },
      ],
      available: 1,
    },
  ]);
  await save(links);
  expect(await check()).toEqual({
    problems: [],
    warnings: [{ code: "no_reroll_sets", section: 1, slot: 1, length: 2 }],
  });
  expect((await admin("GET", `/exams/${id}`)).sections[0].slots).toMatchObject([
    { linkedPoints: upTo(1, 1), sets: [{ id: a, archived: false }] },
  ]);

  const { questions } = await admin("GET", `/question-sets/${a}`);
  const invalid = (slot: unknown) =>
    admin(
      "PUT",
      `/exams/${id}`,
      { title: "x", classIds: [], sections: [{ title: "x", slots: [slot] }] },
      400,
    );
  // A set's question can't be picked by itself, nor can a slot be linked alone.
  await invalid({ minPoints: 0, maxPoints: 1, questionIds: [questions[0].id] });
  await invalid({ linkedPoints: upTo(1), setIds: [a] });
  await invalid({ linkedPoints: [1, 1], setIds: [a] });
  await invalid({ linkedPoints: upTo(1, 1), setIds: [single] });
});

test("a created exam fixes its sets' questions, but not their content", async () => {
  await freshAdmin();
  const [a, b] = (await addSets(["a", "b"])) as [string, string];
  const draft = await admin("POST", "/exams", { title: "Draft" });
  await admin("PUT", `/exams/${draft.id}`, {
    title: "Draft",
    classIds: [],
    sections: [{ title: "x", slots: [{ linkedPoints: upTo(1, 1), setIds: [a, b] }] }],
  });
  const exam = await createExamWithSets(admin, [
    { linkedPoints: upTo(1, 1), setIds: [a] },
  ]);
  const path = `/question-sets/${a}`;
  const [one, two] = (await admin("GET", path)).questions;
  const changes = [
    [two, one],
    [one, two, { text: "more" }],
    [one, { text: "other" }],
  ].map((questions) => ({
    questions: questions.map(({ id, text }: any) => ({ id, text })),
  }));
  await admin("PUT", `/exams/${exam.examId}/archived`, { archived: true });
  for (const body of changes) {
    expect(await admin("PUT", path, body, 409)).toEqual({
      error: "set_in_exam",
      detail: "Oral",
    });
  }
  await admin("PUT", path, {
    title: "Named",
    questions: [
      { id: one.id, text: "a1!" },
      { id: two.id, text: "a2" },
    ],
  });

  // It's free to go while the exam is archived, which can't come back then.
  await admin("PUT", `${path}/archived`, { archived: true });
  await admin("PUT", `/exams/${exam.examId}/archived`, { archived: false }, 409);
  await admin("PUT", `${path}/archived`, { archived: false });
  await admin("PUT", `/exams/${exam.examId}/archived`, { archived: false });
  expect(
    await admin("PUT", `${path}/archived`, { archived: true }, 409),
  ).toEqual({ error: "set_needed", detail: "Oral" });
  await admin("DELETE", path, undefined, 409);

  // One that only a draft uses is deleted, and leaves it.
  expect(await admin("DELETE", `/question-sets/${b}`)).toEqual({
    id: b,
    archived: false,
  });
  const { sections } = await admin("GET", `/exams/${draft.id}`);
  expect(sections[0].slots[0].sets.map((set: any) => set.id)).toEqual([a]);
});

test("deleting a set that a created exam can spare archives it", async () => {
  await freshAdmin();
  const setIds = await addSets(["a", "b"]);
  await createExamWithSets(admin, [{ linkedPoints: upTo(1, 1), setIds }]);
  expect(await admin("DELETE", `/question-sets/${setIds[0]}`)).toEqual({
    id: setIds[0],
    archived: true,
  });
  expect(await admin("GET", "/question-sets?archived=true")).toHaveLength(1);
});

test("what a created exam needs stays, until that exam is archived", async () => {
  for (const [path, error] of [
    ["/questions", "question_needed"],
    ["/question-sets", "set_needed"],
  ] as const) {
    await freshAdmin();
    const isSet = path === "/question-sets";
    const id = isSet
      ? await addSet("a", "b")
      : (await addQuestions(admin, null, [{}]))[0]!;
    const { examId } = await createExamWithSets(admin, [
      isSet
        ? { linkedPoints: upTo(1, 1), setIds: [id] }
        : { minPoints: 0, maxPoints: 1, questionIds: [id] },
    ]);
    const item = `${path}/${id}`;
    const listed = async () =>
      (await admin("GET", path)).map((row: any) => row.id);

    const refusal = { error, detail: "Oral" };
    expect(await admin("DELETE", item, undefined, 409)).toEqual(refusal);
    expect(
      await admin("PUT", `${item}/archived`, { archived: true }, 409),
    ).toEqual(refusal);
    expect(await listed()).toEqual([id]);

    await admin("PUT", `/exams/${examId}/archived`, { archived: true });
    expect(await admin("DELETE", item)).toEqual({ id, archived: true });
    expect(await listed()).toEqual([]);
  }
});

test("a set's number question gets its own number, and replacing it keeps the other scores", async () => {
  await freshAdmin();
  const questions = [numberQuestion(1, 2), { text: "Explain it" }];
  await admin("POST", "/question-sets", {
    questions: [{ ...questions[0], text: "No placeholder" }, questions[1]],
  }, 400);
  const { id: setId } = await admin("POST", "/question-sets", { questions });
  const saved = await admin("GET", `/question-sets/${setId}`);
  expect(saved.questions).toMatchObject([
    questions[0]!,
    { type: "basic", minNumber: null, maxNumber: null },
  ]);
  expect((await admin("GET", "/question-sets"))[0].questions[0]).toMatchObject({
    minNumber: 1,
    maxNumber: 2,
  });

  const [page, explain] = saved.questions;
  expect(
    await admin(
      "PUT",
      `/question-sets/${setId}`,
      { questions: [{ id: page.id, text: "Basic" }, { id: explain.id, text: "x" }] },
      409,
    ),
  ).toEqual({ error: "question_type_locked" });

  const exam = await createExamWithSets(admin, [
    { linkedPoints: upTo(4, 4), setIds: [setId] },
  ]);
  const picked = (await admin("GET", `/exams/${exam.examId}`)).sections[0]
    .slots[0].sets[0].questions[0];
  expect(picked).toMatchObject({ minNumber: 1, maxNumber: 2 });
  const { id, slotIds } = await startAttempt(admin, exam);
  await admin("POST", `/attempts/${id}/slots/${slotIds[0]}/draw`);
  const load = async () => slotsOf(await admin("GET", `/attempts/${id}`));
  const [first, second] = (await load()).map((slot: any) => slot.draw);
  expect([1, 2]).toContain(first.number);
  expect(second.number).toBeNull();
  // Without a title, the set is called like its first question in the bank.
  expect(second.setTitle).toBe("Read page 1–2");

  for (const { id: drawId } of [first, second]) {
    await admin("PATCH", `/attempts/${id}/draws/${drawId}`, { points: 3 });
  }
  await admin(
    "POST",
    `/attempts/${id}/draws/${first.id}/replace-number`,
    undefined,
    200,
  );
  const after = await load();
  expect(after[0].draw).toMatchObject({
    id: first.id,
    number: 3 - first.number,
    replacedNumbers: [first.number],
    points: null,
  });
  expect(after[1].draw).toMatchObject({ id: second.id, points: 3 });
});
