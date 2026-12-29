import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Criterion } from "../shared/scoring.js";
import type { Database } from "./db/index.js";
import {
  criteria,
  draws,
  examSections,
  examSlots,
  questions,
  slotQuestions,
} from "./db/schema.js";
import { matchSlots } from "./slot-matching.js";

interface SelectionContext {
  organizationId: string;
  attemptId: string;
  examId: string;
  studentId: string;
  slotId: string;
  /** Whether the slot already has a question, which is being replaced. */
  isReroll: boolean;
}

/**
 * The rule for which question a student gets: a random active one picked for
 * the slot that this attempt hasn't drawn yet, and that leaves the slots still
 * empty as many questions as they had. Undefined when there is none.
 */
export async function selectQuestion(
  db: Database,
  { organizationId, attemptId, examId, slotId, isReroll }: SelectionContext,
) {
  const attemptDraws = await db
    .select({
      slotId: draws.slotId,
      questionId: draws.questionId,
      status: draws.status,
    })
    .from(draws)
    .where(
      and(
        eq(draws.attemptId, attemptId),
        eq(draws.organizationId, organizationId),
      ),
    );
  const picked = await db
    .select({
      slotId: slotQuestions.slotId,
      questionId: slotQuestions.questionId,
    })
    .from(slotQuestions)
    .innerJoin(questions, eq(questions.id, slotQuestions.questionId))
    .innerJoin(examSlots, eq(examSlots.id, slotQuestions.slotId))
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .where(
      and(
        eq(examSections.examId, examId),
        eq(slotQuestions.organizationId, organizationId),
        isNull(questions.archivedAt),
      ),
    )
    .orderBy(sql`random()`);

  const drawn = new Set(attemptDraws.map(({ questionId }) => questionId));
  const filled = new Set(
    attemptDraws
      .filter(({ status }) => status === "open" || status === "scored")
      .map((draw) => draw.slotId),
  );
  const undrawn = picked.filter(({ questionId }) => !drawn.has(questionId));
  const candidates = undrawn
    .filter((row) => row.slotId === slotId)
    .map(({ questionId }) => questionId);
  const others = [
    ...Map.groupBy(
      undrawn.filter((row) => row.slotId !== slotId && !filled.has(row.slotId)),
      (row) => row.slotId,
    ).values(),
  ].map((rows) => rows.map(({ questionId }) => questionId));

  const fillable = matchSlots(others).filled;
  const harmless = candidates.find(
    (candidate) =>
      matchSlots(others.map((ids) => ids.filter((id) => id !== candidate)))
        .filled === fillable,
  );
  // Only when a question was archived mid-attempt can an empty slot have none
  // that is harmless. One of the slots goes without either way.
  const chosen = harmless ?? (isReroll ? undefined : candidates[0]);
  if (!chosen) return undefined;
  const [question] = await db
    .select()
    .from(questions)
    .where(
      and(
        eq(questions.id, chosen),
        eq(questions.organizationId, organizationId),
      ),
    );
  return question;
}

export function loadCriteria(
  db: Database,
  organizationId: string,
  questionId: string,
): Promise<Criterion[]> {
  return db
    .select({
      id: criteria.id,
      label: criteria.label,
      kind: criteria.kind,
      weight: criteria.weight,
      maxCount: criteria.maxCount,
    })
    .from(criteria)
    .where(
      and(
        eq(criteria.questionId, questionId),
        eq(criteria.organizationId, organizationId),
      ),
    )
    .orderBy(asc(criteria.position));
}
