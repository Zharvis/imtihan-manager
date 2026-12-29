import { and, asc, eq, exists, isNotNull, sql } from "drizzle-orm";
import type {
  ExamProblem,
  ExamWarning,
  SlotPosition,
} from "../shared/schemas/exam.js";
import type { Database } from "./db/index.js";
import {
  examClasses,
  examSections,
  examSlots,
  exams,
  questions,
  slotQuestions,
} from "./db/schema.js";
import { ApiError } from "./errors.js";
import { canFillSlots, matchSlots } from "./slot-matching.js";

/** An exam's sections in order, each with its slots in order. */
export async function loadSections(
  db: Database,
  organizationId: string,
  examId: string,
) {
  // One at a time: a transaction's connection can't run queries in parallel.
  const sections = await db
    .select({ id: examSections.id, title: examSections.title })
    .from(examSections)
    .where(
      and(
        eq(examSections.examId, examId),
        eq(examSections.organizationId, organizationId),
      ),
    )
    .orderBy(asc(examSections.position));
  const slots = await db
    .select({
      id: examSlots.id,
      sectionId: examSlots.sectionId,
      maxPoints: examSlots.maxPoints,
    })
    .from(examSlots)
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .where(
      and(
        eq(examSections.examId, examId),
        eq(examSlots.organizationId, organizationId),
      ),
    )
    .orderBy(asc(examSlots.position));
  return sections.map((section) => ({
    ...section,
    slots: slots.filter((slot) => slot.sectionId === section.id),
  }));
}

export async function loadClassIds(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const rows = await db
    .select({ classId: examClasses.classId })
    .from(examClasses)
    .where(
      and(
        eq(examClasses.examId, examId),
        eq(examClasses.organizationId, organizationId),
      ),
    );
  return rows.map((row) => row.classId);
}

/** The questions picked for each of an exam's slots, archived ones included. */
export async function loadSlotQuestions(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const rows = await db
    .select({
      slotId: slotQuestions.slotId,
      id: questions.id,
      text: questions.text,
      archived: sql<boolean>`${isNotNull(questions.archivedAt)}`,
    })
    .from(slotQuestions)
    .innerJoin(questions, eq(questions.id, slotQuestions.questionId))
    .innerJoin(examSlots, eq(examSlots.id, slotQuestions.slotId))
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .where(
      and(
        eq(examSections.examId, examId),
        eq(slotQuestions.organizationId, organizationId),
      ),
    )
    .orderBy(asc(questions.createdAt), asc(questions.id));
  const bySlot = Map.groupBy(rows, (row) => row.slotId);
  return (slotId: string) =>
    (bySlot.get(slotId) ?? []).map(({ id, text, archived }) => ({
      id,
      text,
      archived,
    }));
}

/** An exam's slots in order, each with the IDs that can still be drawn. */
async function loadSlotOptions(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const sections = await loadSections(db, organizationId, examId);
  const picked = await loadSlotQuestions(db, organizationId, examId);
  return sections.map((section) => ({
    ...section,
    slots: section.slots.map((slot) => ({
      ...slot,
      options: picked(slot.id)
        .filter(({ archived }) => !archived)
        .map(({ id }) => id),
    })),
  }));
}

/** What stops a draft from being created, and what to warn about. */
export async function checkExam(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const classIds = await loadClassIds(db, organizationId, examId);
  const sections = await loadSlotOptions(db, organizationId, examId);
  const problems: ExamProblem[] = [];
  const positions: SlotPosition[] = [];
  const options: string[][] = [];

  if (classIds.length === 0) problems.push({ code: "no_class" });
  if (sections.length === 0) problems.push({ code: "no_section" });
  sections.forEach(({ slots }, sectionIndex) => {
    const section = sectionIndex + 1;
    if (slots.length === 0) problems.push({ code: "empty_section", section });
    slots.forEach((slot, slotIndex) => {
      const position = { section, slot: slotIndex + 1 };
      if (slot.maxPoints === null) {
        problems.push({ code: "slot_without_points", ...position });
      }
      if (slot.options.length === 0) {
        problems.push({ code: "slot_without_questions", ...position });
      } else {
        positions.push(position);
        options.push(slot.options);
      }
    });
  });

  const { shortages } = matchSlots(options);
  for (const { slots, available } of shortages) {
    problems.push({
      code: "too_few_questions",
      slots: slots.map((index) => positions[index]!),
      available,
    });
  }
  // A slot can be rerolled if there would be room for it twice.
  const warnings: ExamWarning[] =
    shortages.length > 0
      ? []
      : positions
          .filter((_, index) => !canFillSlots([...options, options[index]!]))
          .map((position) => ({ code: "no_reroll_questions", ...position }));
  return { problems, warnings };
}

/** Refuses when a created exam no longer has a question for every slot. */
export async function assertCanFill(
  db: Database,
  organizationId: string,
  examId: string,
  error: ApiError,
) {
  const sections = await loadSlotOptions(db, organizationId, examId);
  const options = sections.flatMap(({ slots }) =>
    slots.map((slot) => slot.options),
  );
  if (!canFillSlots(options)) throw error;
}

/**
 * Locks the exams a question is picked for, so none of them can be created and
 * no other question archived until this transaction ends.
 */
export function lockExamsWithQuestion(
  tx: Database,
  organizationId: string,
  questionId: string,
) {
  const picked = tx
    .select({ id: slotQuestions.slotId })
    .from(slotQuestions)
    .innerJoin(examSlots, eq(examSlots.id, slotQuestions.slotId))
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .where(
      and(
        eq(examSections.examId, exams.id),
        eq(slotQuestions.questionId, questionId),
      ),
    );
  return tx
    .select({
      id: exams.id,
      title: exams.title,
      status: exams.status,
      archivedAt: exams.archivedAt,
    })
    .from(exams)
    .where(and(eq(exams.organizationId, organizationId), exists(picked)))
    .orderBy(asc(exams.id))
    .for("update");
}
