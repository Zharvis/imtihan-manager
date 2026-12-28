import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import type { ExamProblem, ExamWarning } from "../shared/schemas/exam.js";
import type { Database } from "./db/index.js";
import {
  categories,
  examClasses,
  examSections,
  examSlots,
  questions,
} from "./db/schema.js";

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
      categoryId: examSlots.categoryId,
      categoryName: categories.name,
      maxPoints: examSlots.maxPoints,
    })
    .from(examSlots)
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .leftJoin(categories, eq(categories.id, examSlots.categoryId))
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

/** What stops a draft from being created, and what to warn about. */
export async function checkExam(
  db: Database,
  organizationId: string,
  examId: string,
) {
  const classIds = await loadClassIds(db, organizationId, examId);
  const sections = await loadSections(db, organizationId, examId);
  const problems: ExamProblem[] = [];
  const warnings: ExamWarning[] = [];

  if (classIds.length === 0) problems.push({ code: "no_class" });
  if (sections.length === 0) problems.push({ code: "no_section" });

  const slotsPerCategory = new Map<string, number>();
  sections.forEach((section, sectionIndex) => {
    if (section.slots.length === 0) {
      problems.push({ code: "empty_section", section: sectionIndex + 1 });
    }
    section.slots.forEach(({ categoryId }, slotIndex) => {
      if (!categoryId) {
        problems.push({
          code: "slot_without_category",
          section: sectionIndex + 1,
          slot: slotIndex + 1,
        });
        return;
      }
      slotsPerCategory.set(
        categoryId,
        (slotsPerCategory.get(categoryId) ?? 0) + 1,
      );
    });
  });

  if (slotsPerCategory.size > 0) {
    const rows = await db
      .select({
        id: categories.id,
        name: categories.name,
        available: count(questions.id),
      })
      .from(categories)
      .leftJoin(
        questions,
        and(
          eq(questions.categoryId, categories.id),
          isNull(questions.archivedAt),
        ),
      )
      .where(
        and(
          eq(categories.organizationId, organizationId),
          inArray(categories.id, [...slotsPerCategory.keys()]),
        ),
      )
      .groupBy(categories.id)
      .orderBy(asc(categories.name));
    for (const { id, name, available } of rows) {
      const needed = slotsPerCategory.get(id)!;
      if (available < needed) {
        problems.push({
          code: "too_few_questions",
          category: name,
          needed,
          available,
        });
      } else if (available === needed) {
        warnings.push({ code: "no_reroll_questions", category: name });
      }
    }
  }
  return { problems, warnings };
}
