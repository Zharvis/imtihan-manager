import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { nameKey } from "../shared/names.js";
import {
  setName,
  type bulkQuestionSetsSchema,
  type questionSetSchema,
} from "../shared/schemas/question-set.js";
import type { Database } from "./db/index.js";
import { lockOrganization } from "./db/lock.js";
import {
  examSections,
  examSlots,
  exams,
  linkSets,
  questions,
  questionSets,
  slotLinks,
} from "./db/schema.js";
import {
  ApiError,
  notFound,
  withUniqueName,
} from "./errors.js";
import { assertCanFill, lockExamsWithSet } from "./exam-structure.js";
import {
  assertPlace,
  ensurePlaces,
  insertCriteria,
  replaceCriteria,
} from "./question-bank.js";

type SetInput = z.output<typeof questionSetSchema>;

const ownedSet = (id: string, organizationId: string) =>
  and(eq(questionSets.id, id), eq(questionSets.organizationId, organizationId));

/** Newest first, each with its questions in order. */
export async function loadSets(
  db: Database,
  organizationId: string,
  where?: SQL,
) {
  const rows = await db
    .select({
      id: questionSets.id,
      title: questionSets.title,
      placeId: questionSets.placeId,
      archivedAt: questionSets.archivedAt,
      createdAt: questionSets.createdAt,
      question: {
        id: questions.id,
        text: questions.text,
        minNumber: questions.minNumber,
        maxNumber: questions.maxNumber,
      },
    })
    .from(questionSets)
    .innerJoin(questions, eq(questions.setId, questionSets.id))
    .where(and(eq(questionSets.organizationId, organizationId), where))
    .orderBy(
      desc(questionSets.createdAt),
      questionSets.id,
      asc(questions.setPosition),
    );
  return [...Map.groupBy(rows, (row) => row.id).values()].map((group) => {
    const { question: _question, ...set } = group[0]!;
    return { ...set, questions: group.map(({ question }) => question) };
  });
}

export async function createSet(
  db: Database,
  organizationId: string,
  { placeId, title, questions: input }: SetInput,
) {
  await assertPlace(db, organizationId, placeId);
  return db.transaction(async (tx) => {
    const [set] = await tx
      .insert(questionSets)
      .values({ organizationId, placeId, title })
      .returning({ id: questionSets.id });
    for (const [setPosition, question] of input.entries()) {
      await insertQuestion(tx, organizationId, set!.id, setPosition, question);
    }
    return set!;
  });
}

async function insertQuestion(
  tx: Database,
  organizationId: string,
  setId: string,
  setPosition: number,
  { criteria, id: _id, ...content }: SetInput["questions"][number],
) {
  const [row] = await tx
    .insert(questions)
    .values({ ...content, organizationId, setId, setPosition })
    .returning({ id: questions.id });
  await insertCriteria(tx, organizationId, row!.id, criteria);
}

/**
 * Content can always change. Which questions it has, and their order, can't
 * once a created exam uses it: its slots and their points are fixed.
 */
export async function updateSet(
  db: Database,
  organizationId: string,
  id: string,
  { placeId, title, questions: input }: SetInput,
) {
  await assertPlace(db, organizationId, placeId);
  await db.transaction(async (tx) => {
    // Creating an exam locks its sets too, so it can't happen in between.
    const [set] = await tx
      .select({ id: questionSets.id })
      .from(questionSets)
      .where(ownedSet(id, organizationId))
      .for("update");
    if (!set) throw notFound();
    const current = await tx
      .select({ id: questions.id, type: questions.type })
      .from(questions)
      .where(
        and(
          eq(questions.setId, id),
          eq(questions.organizationId, organizationId),
        ),
      )
      .orderBy(asc(questions.setPosition));

    const known = new Map(current.map(({ id, type }) => [id, type]));
    const kept = input.flatMap((question) => question.id ?? []);
    if (
      new Set(kept).size !== kept.length ||
      kept.some((questionId) => !known.has(questionId))
    ) {
      throw new ApiError(400, "invalid_reference");
    }
    if (input.some(({ id, type }) => id && known.get(id) !== type)) {
      throw new ApiError(409, "question_type_locked");
    }
    const sameQuestions =
      input.length === current.length &&
      input.every((question, index) => question.id === current[index]!.id);
    if (!sameQuestions) {
      const [exam] = await tx
        .select({ title: exams.title })
        .from(exams)
        .innerJoin(examSections, eq(examSections.examId, exams.id))
        .innerJoin(slotLinks, eq(slotLinks.sectionId, examSections.id))
        .innerJoin(linkSets, eq(linkSets.linkId, slotLinks.id))
        .where(
          and(
            eq(linkSets.setId, id),
            eq(exams.organizationId, organizationId),
            eq(exams.status, "created"),
          ),
        )
        .limit(1);
      if (exam) throw new ApiError(409, "set_in_exam", exam.title);
    }

    await tx
      .update(questionSets)
      .set({ placeId, title })
      .where(ownedSet(id, organizationId));
    const removed = [...known.keys()].filter(
      (questionId) => !kept.includes(questionId),
    );
    if (removed.length > 0) {
      await tx
        .delete(questions)
        .where(
          and(
            inArray(questions.id, removed),
            eq(questions.organizationId, organizationId),
          ),
        );
    }
    for (const [setPosition, question] of input.entries()) {
      if (!question.id) {
        await insertQuestion(tx, organizationId, id, setPosition, question);
        continue;
      }
      await tx
        .update(questions)
        .set({
          setPosition,
          text: question.text,
          minNumber: question.minNumber,
          maxNumber: question.maxNumber,
          modelAnswer: question.modelAnswer,
        })
        .where(
          and(
            eq(questions.id, question.id),
            eq(questions.organizationId, organizationId),
          ),
        );
      await replaceCriteria(tx, organizationId, question.id, question.criteria);
    }
  });
}

/** Refuses when a created exam that is still in use couldn't do without it. */
export async function archiveSet(
  tx: Database,
  organizationId: string,
  id: string,
) {
  const usedBy = await lockExamsWithSet(tx, organizationId, id);
  const [row] = await tx
    .update(questionSets)
    .set({ archivedAt: new Date() })
    .where(ownedSet(id, organizationId))
    .returning({ id: questionSets.id, archivedAt: questionSets.archivedAt });
  if (!row) throw notFound();
  for (const exam of usedBy) {
    if (exam.status !== "created" || exam.archivedAt) continue;
    const error = new ApiError(409, "set_needed", exam.title);
    await assertCanFill(tx, organizationId, exam.id, error);
  }
  return row;
}

export async function restoreSet(
  db: Database,
  organizationId: string,
  id: string,
) {
  const [row] = await db
    .update(questionSets)
    .set({ archivedAt: null })
    .where(ownedSet(id, organizationId))
    .returning({ id: questionSets.id, archivedAt: questionSets.archivedAt });
  if (!row) throw notFound();
  return row;
}

/** Also takes it out of drafts. Fails if a created exam uses it. */
export async function deleteSet(
  tx: Database,
  organizationId: string,
  id: string,
) {
  const usedBy = await lockExamsWithSet(tx, organizationId, id);
  const draftIds = usedBy
    .filter(({ status }) => status === "draft")
    .map((exam) => exam.id);
  if (draftIds.length > 0) {
    const draftLinks = tx
      .select({ id: slotLinks.id })
      .from(slotLinks)
      .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
      .where(inArray(examSections.examId, draftIds));
    await tx
      .delete(linkSets)
      .where(
        and(
          eq(linkSets.setId, id),
          eq(linkSets.organizationId, organizationId),
          inArray(linkSets.linkId, draftLinks),
        ),
      );
  }
  const [row] = await tx
    .delete(questionSets)
    .where(ownedSet(id, organizationId))
    .returning({ id: questionSets.id });
  if (!row) throw notFound();
  return row;
}

/**
 * Adds a list of sets, and the places it names that don't exist yet. Skips a
 * set whose questions are already in the same place in the same order, so a
 * list can be added again.
 */
export function addSets(
  db: Database,
  organizationId: string,
  { sets: input }: z.output<typeof bulkQuestionSetsSchema>,
) {
  const add = () =>
    db.transaction(async (tx) => {
      // One list at a time, or two could add the same sets.
      await lockOrganization(tx, organizationId);
      const located = input.map(({ field, course, topic, questions: rows }) => ({
        questions: rows,
        path: [field, course, topic].filter((name) => name !== null),
      }));
      const { createdPlaces, placeIdOf } = await ensurePlaces(
        tx,
        organizationId,
        located.map(({ path }) => path),
      );

      const setKey = (placeId: string | null, rows: { text: string }[]) =>
        JSON.stringify([placeId, ...rows.map(({ text }) => nameKey(text))]);
      const existing = await loadSets(tx, organizationId);
      const seen = new Set(
        existing.map((set) => setKey(set.placeId, set.questions)),
      );
      const added = located.flatMap((set) => {
        const placeId = placeIdOf(set.path);
        const key = setKey(placeId, set.questions);
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ id: randomUUID(), placeId, questions: set.questions }];
      });
      if (added.length > 0) {
        await tx.insert(questionSets).values(
          added.map(({ id, placeId }, index) => ({
            id,
            organizationId,
            placeId,
            // The bank shows the newest first, so this keeps the list's order.
            createdAt: sql`now() - ${index}::int * interval '1 microsecond'`,
          })),
        );
        await tx.insert(questions).values(
          added.flatMap((set) =>
            set.questions.map((question, setPosition) => ({
              ...question,
              organizationId,
              setId: set.id,
              setPosition,
            })),
          ),
        );
      }
      return {
        added: added.length,
        skipped: input.length - added.length,
        createdPlaces,
      };
    });
  return withUniqueName(add);
}

/** The linked slots a set fills, and what each draw copies from it. */
export async function loadSetForDraw(
  tx: Database,
  organizationId: string,
  linkId: string,
  setId: string,
) {
  const slots = await tx
    .select({
      id: examSlots.id,
      minPoints: examSlots.minPoints,
      maxPoints: examSlots.maxPoints,
    })
    .from(examSlots)
    .where(
      and(
        eq(examSlots.linkId, linkId),
        eq(examSlots.organizationId, organizationId),
      ),
    )
    .orderBy(asc(examSlots.position));
  const rows = await tx
    .select({
      title: questionSets.title,
      id: questions.id,
      text: questions.text,
      minNumber: questions.minNumber,
      maxNumber: questions.maxNumber,
      modelAnswer: questions.modelAnswer,
    })
    .from(questions)
    .innerJoin(questionSets, eq(questionSets.id, questions.setId))
    .where(
      and(
        eq(questions.setId, setId),
        eq(questions.organizationId, organizationId),
      ),
    )
    .orderBy(asc(questions.setPosition));
  if (rows.length !== slots.length) {
    throw new Error(`Question set ${setId} doesn't fit linked slots ${linkId}`);
  }
  return {
    name: setName({ title: rows[0]!.title, questions: rows }),
    slots: slots.map((slot, index) => ({ ...slot, question: rows[index]! })),
  };
}
