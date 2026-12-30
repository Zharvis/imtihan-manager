import { and, asc, eq, exists, inArray, type SQL } from "drizzle-orm";
import type { ErrorCode } from "../shared/errors.js";
import type { Database } from "./db/index.js";
import {
  examSections,
  examSlots,
  exams,
  linkSets,
  questions,
  questionSets,
  slotLinks,
  slotQuestions,
} from "./db/schema.js";
import { ApiError, isForeignKeyViolation, notFound } from "./errors.js";
import { assertCanFill } from "./exam-structure.js";
import { ownedQuestion, ownedSet } from "./question-bank.js";

/** What differs between questions and question sets. */
interface Withdrawable {
  /** The refusal when a created exam can't do without it. */
  neededError: ErrorCode;
  /** A condition for a query on `exams`: whether the exam has it picked. */
  isPicked: (tx: Database, id: string) => SQL;
  unpick: (
    tx: Database,
    organizationId: string,
    id: string,
    examIds: string[],
  ) => Promise<unknown>;
  archive: (
    tx: Database,
    organizationId: string,
    id: string,
  ) => Promise<{ id: string; archivedAt: Date | null }[]>;
  delete: (
    tx: Database,
    organizationId: string,
    id: string,
  ) => Promise<{ id: string }[]>;
}

const question: Withdrawable = {
  neededError: "question_needed",
  isPicked: (tx, id) =>
    exists(
      tx
        .select({ id: slotQuestions.slotId })
        .from(slotQuestions)
        .innerJoin(examSlots, eq(examSlots.id, slotQuestions.slotId))
        .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
        .where(
          and(
            eq(examSections.examId, exams.id),
            eq(slotQuestions.questionId, id),
          ),
        ),
    ),
  unpick: (tx, organizationId, id, examIds) =>
    tx.delete(slotQuestions).where(
      and(
        eq(slotQuestions.questionId, id),
        eq(slotQuestions.organizationId, organizationId),
        inArray(
          slotQuestions.slotId,
          tx
            .select({ id: examSlots.id })
            .from(examSlots)
            .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
            .where(inArray(examSections.examId, examIds)),
        ),
      ),
    ),
  archive: (tx, organizationId, id) =>
    tx
      .update(questions)
      .set({ archivedAt: new Date() })
      .where(ownedQuestion(id, organizationId))
      .returning({ id: questions.id, archivedAt: questions.archivedAt }),
  delete: (tx, organizationId, id) =>
    tx
      .delete(questions)
      .where(ownedQuestion(id, organizationId))
      .returning({ id: questions.id }),
};

const set: Withdrawable = {
  neededError: "set_needed",
  isPicked: (tx, id) =>
    exists(
      tx
        .select({ id: linkSets.linkId })
        .from(linkSets)
        .innerJoin(slotLinks, eq(slotLinks.id, linkSets.linkId))
        .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
        .where(and(eq(examSections.examId, exams.id), eq(linkSets.setId, id))),
    ),
  unpick: (tx, organizationId, id, examIds) =>
    tx.delete(linkSets).where(
      and(
        eq(linkSets.setId, id),
        eq(linkSets.organizationId, organizationId),
        inArray(
          linkSets.linkId,
          tx
            .select({ id: slotLinks.id })
            .from(slotLinks)
            .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
            .where(inArray(examSections.examId, examIds)),
        ),
      ),
    ),
  archive: (tx, organizationId, id) =>
    tx
      .update(questionSets)
      .set({ archivedAt: new Date() })
      .where(ownedSet(id, organizationId))
      .returning({ id: questionSets.id, archivedAt: questionSets.archivedAt }),
  delete: (tx, organizationId, id) =>
    tx
      .delete(questionSets)
      .where(ownedSet(id, organizationId))
      .returning({ id: questionSets.id }),
};

const KINDS = { question, set };
type Kind = keyof typeof KINDS;

/**
 * Locks the exams it's picked for, so none of them can be created and nothing
 * else they use withdrawn until this transaction ends.
 */
const lockExams = (
  tx: Database,
  { isPicked }: Withdrawable,
  organizationId: string,
  id: string,
) =>
  tx
    .select({
      id: exams.id,
      title: exams.title,
      status: exams.status,
      archivedAt: exams.archivedAt,
    })
    .from(exams)
    .where(and(eq(exams.organizationId, organizationId), isPicked(tx, id)))
    .orderBy(asc(exams.id))
    .for("update");

/** Refuses when a created exam that is still in use couldn't do without it. */
export function archiveFromBank(
  db: Database,
  kind: Kind,
  organizationId: string,
  id: string,
) {
  const item = KINDS[kind];
  return db.transaction(async (tx) => {
    const usedBy = await lockExams(tx, item, organizationId, id);
    const [row] = await item.archive(tx, organizationId, id);
    if (!row) throw notFound();
    for (const exam of usedBy) {
      if (exam.status !== "created" || exam.archivedAt) continue;
      const error = new ApiError(409, item.neededError, exam.title);
      await assertCanFill(tx, organizationId, exam.id, error);
    }
    return row;
  });
}

/**
 * Also takes it out of drafts. One that a created exam uses is archived
 * instead, so history stays complete, or refused like any archiving.
 */
export async function deleteFromBank(
  db: Database,
  kind: Kind,
  organizationId: string,
  id: string,
) {
  const item = KINDS[kind];
  try {
    await db.transaction(async (tx) => {
      const usedBy = await lockExams(tx, item, organizationId, id);
      const draftIds = usedBy
        .filter(({ status }) => status === "draft")
        .map((exam) => exam.id);
      if (draftIds.length > 0) {
        await item.unpick(tx, organizationId, id, draftIds);
      }
      const [row] = await item.delete(tx, organizationId, id);
      if (!row) throw notFound();
    });
    return { id, archived: false };
  } catch (error) {
    if (!isForeignKeyViolation(error)) throw error;
  }
  await archiveFromBank(db, kind, organizationId, id);
  return { id, archived: true };
}
