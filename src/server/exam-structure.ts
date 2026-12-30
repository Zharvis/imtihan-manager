import { and, asc, eq, exists, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import type {
  ExamProblem,
  ExamWarning,
  LinkPosition,
  SlotPosition,
} from "../shared/schemas/exam.js";
import { setName } from "../shared/schemas/question-set.js";
import { isFixed } from "../shared/slot-kinds.js";
import type { Database } from "./db/index.js";
import {
  examClasses,
  examSections,
  examSlots,
  exams,
  linkSets,
  questions,
  questionSets,
  slotLinks,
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
      linkId: examSlots.linkId,
      heading: examSlots.heading,
      minPoints: examSlots.minPoints,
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
      minNumber: questions.minNumber,
      maxNumber: questions.maxNumber,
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
    (bySlot.get(slotId) ?? []).map(
      ({ slotId: _slotId, ...question }) => question,
    );
}

/** The sets picked for each of an exam's linked slots, archived ones included. */
export async function loadLinkSets(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const rows = await db
    .select({
      linkId: linkSets.linkId,
      id: questionSets.id,
      title: questionSets.title,
      archived: sql<boolean>`${isNotNull(questionSets.archivedAt)}`,
      question: {
        id: questions.id,
        text: questions.text,
        minNumber: questions.minNumber,
        maxNumber: questions.maxNumber,
      },
    })
    .from(linkSets)
    .innerJoin(questionSets, eq(questionSets.id, linkSets.setId))
    .innerJoin(questions, eq(questions.setId, questionSets.id))
    .innerJoin(slotLinks, eq(slotLinks.id, linkSets.linkId))
    .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
    .where(
      and(
        eq(examSections.examId, examId),
        eq(linkSets.organizationId, organizationId),
      ),
    )
    .orderBy(
      asc(questionSets.createdAt),
      asc(questionSets.id),
      asc(questions.setPosition),
    );
  const byLink = Map.groupBy(rows, (row) => row.linkId);
  return (linkId: string) =>
    [
      ...Map.groupBy(byLink.get(linkId) ?? [], (row) => row.id).values(),
    ].map((group) => ({
      id: group[0]!.id,
      title: group[0]!.title,
      archived: group[0]!.archived,
      questions: group.map(({ question }) => question),
    }));
}

/** A section's slots in order, with linked ones kept together. */
export function groupSlots<T extends { linkId: string | null }>(slots: T[]) {
  const groups: { linkId: string | null; slots: T[] }[] = [];
  for (const slot of slots) {
    const last = groups.at(-1);
    if (last && slot.linkId !== null && last.linkId === slot.linkId) {
      last.slots.push(slot);
    } else {
      groups.push({ linkId: slot.linkId, slots: [slot] });
    }
  }
  return groups;
}

/** What each slot, and each group of linked slots, can still draw. */
async function loadOptions(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const sections = await loadSections(db, organizationId, examId);
  const picked = await loadSlotQuestions(db, organizationId, examId);
  const pickedSets = await loadLinkSets(db, organizationId, examId);
  const active = (rows: { id: string; archived: boolean }[]) =>
    rows.filter(({ archived }) => !archived).map(({ id }) => id);

  const slots: { position: SlotPosition; options: string[] }[] = [];
  const links: {
    position: LinkPosition;
    options: string[];
    misfits: string[];
  }[] = [];
  sections.forEach((section, sectionIndex) => {
    let slot = 1;
    for (const group of groupSlots(section.slots)) {
      const position = { section: sectionIndex + 1, slot };
      const { length } = group.slots;
      slot += length;
      // A fixed slot draws nothing.
      if (isFixed(group.slots[0]!)) continue;
      if (group.linkId === null) {
        slots.push({ position, options: active(picked(group.slots[0]!.id)) });
        continue;
      }
      const sets = pickedSets(group.linkId);
      links.push({
        position: { ...position, length },
        options: active(sets),
        // Archived ones too, because they can come back.
        misfits: sets
          .filter((set) => set.questions.length !== length)
          .map(setName),
      });
    }
  });
  return { sections, slots, links };
}

/** What stops a draft from being created, and what to warn about. */
export async function checkExam(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const classIds = await loadClassIds(db, organizationId, examId);
  const { sections, slots, links } = await loadOptions(
    db,
    organizationId,
    examId,
  );
  const problems: ExamProblem[] = [];

  if (classIds.length === 0) problems.push({ code: "no_class" });
  if (sections.length === 0) problems.push({ code: "no_section" });
  sections.forEach((section, sectionIndex) => {
    const number = sectionIndex + 1;
    if (section.slots.length === 0) {
      problems.push({ code: "empty_section", section: number });
    }
    section.slots.forEach(({ heading, minPoints, maxPoints }, slotIndex) => {
      const position = { section: number, slot: slotIndex + 1 };
      if (heading === "") {
        problems.push({ code: "slot_without_heading", ...position });
      }
      if (maxPoints === null) {
        problems.push({ code: "slot_without_points", ...position });
      } else if (minPoints >= maxPoints) {
        problems.push({ code: "minimum_not_below_maximum", ...position });
      }
    });
    for (const { position, options } of slots) {
      if (position.section === number && options.length === 0) {
        problems.push({ code: "slot_without_questions", ...position });
      }
    }
    for (const { position, options, misfits } of links) {
      if (position.section !== number) continue;
      if (options.length === 0) {
        problems.push({ code: "links_without_sets", ...position });
      }
      if (misfits.length > 0) {
        problems.push({ code: "sets_dont_fit", sets: misfits, ...position });
      }
    }
  });

  const questionCheck = checkSupply(slots);
  for (const { positions, available } of questionCheck.shortages) {
    problems.push({ code: "too_few_questions", slots: positions, available });
  }
  const setCheck = checkSupply(links);
  for (const { positions, available } of setCheck.shortages) {
    problems.push({ code: "too_few_sets", links: positions, available });
  }
  const warnings: ExamWarning[] = [
    ...questionCheck.withoutSpare.map((position) => ({
      code: "no_reroll_questions" as const,
      ...position,
    })),
    ...setCheck.withoutSpare.map((position) => ({
      code: "no_reroll_sets" as const,
      ...position,
    })),
  ];
  return { problems, warnings };
}

/** Where options run short, leaving out what has none at all. */
function checkSupply<P>(all: { position: P; options: string[] }[]) {
  const rows = all.filter(({ options }) => options.length > 0);
  const options = rows.map((row) => row.options);
  const shortages = matchSlots(options).shortages.map(
    ({ slots, available }) => ({
      positions: slots.map((index) => rows[index]!.position),
      available,
    }),
  );
  // One can be rerolled if there would be room for it twice.
  const withoutSpare =
    shortages.length > 0
      ? []
      : rows
          .filter((row) => !canFillSlots([...options, row.options]))
          .map(({ position }) => position);
  return { shortages, withoutSpare };
}

/** Refuses when a created exam no longer has a question or set for every slot. */
export async function assertCanFill(
  db: Database,
  organizationId: string,
  examId: string,
  error: ApiError,
) {
  const { slots, links } = await loadOptions(db, organizationId, examId);
  for (const rows of [slots, links]) {
    if (!canFillSlots(rows.map(({ options }) => options))) throw error;
  }
}

/** Keeps the length of an exam's sets until this transaction ends. */
export function lockSetsOfExam(
  tx: Database,
  organizationId: string,
  examId: string,
) {
  const picked = tx
    .select({ id: linkSets.setId })
    .from(linkSets)
    .innerJoin(slotLinks, eq(slotLinks.id, linkSets.linkId))
    .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
    .where(eq(examSections.examId, examId));
  return tx
    .select({ id: questionSets.id })
    .from(questionSets)
    .where(
      and(
        eq(questionSets.organizationId, organizationId),
        inArray(questionSets.id, picked),
      ),
    )
    .orderBy(asc(questionSets.id))
    .for("share");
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
  return lockExams(
    tx,
    and(eq(exams.organizationId, organizationId), exists(picked)),
  );
}

/** The same for a question set. */
export function lockExamsWithSet(
  tx: Database,
  organizationId: string,
  setId: string,
) {
  const picked = tx
    .select({ id: linkSets.linkId })
    .from(linkSets)
    .innerJoin(slotLinks, eq(slotLinks.id, linkSets.linkId))
    .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
    .where(and(eq(examSections.examId, exams.id), eq(linkSets.setId, setId)));
  return lockExams(
    tx,
    and(eq(exams.organizationId, organizationId), exists(picked)),
  );
}

function lockExams(tx: Database, where: SQL | undefined) {
  return tx
    .select({
      id: exams.id,
      title: exams.title,
      status: exams.status,
      archivedAt: exams.archivedAt,
    })
    .from(exams)
    .where(where)
    .orderBy(asc(exams.id))
    .for("update");
}
