import { and, asc, eq, isNull, notInArray, sql } from "drizzle-orm";
import type { Criterion } from "../shared/scoring.js";
import type { Database } from "./db/index.js";
import { criteria, draws, questions } from "./db/schema.js";

interface SelectionContext {
  organizationId: string;
  attemptId: string;
  studentId: string;
  categoryId: string;
}

/**
 * The rule for which question a student gets: a random active one from the
 * category that this attempt hasn't drawn yet. Undefined when none are left.
 */
export async function selectQuestion(
  db: Database,
  { organizationId, attemptId, categoryId }: SelectionContext,
) {
  const alreadyDrawn = db
    .select({ id: draws.questionId })
    .from(draws)
    .where(
      and(
        eq(draws.attemptId, attemptId),
        eq(draws.organizationId, organizationId),
      ),
    );
  const [question] = await db
    .select()
    .from(questions)
    .where(
      and(
        eq(questions.organizationId, organizationId),
        eq(questions.categoryId, categoryId),
        isNull(questions.archivedAt),
        notInArray(questions.id, alreadyDrawn),
      ),
    )
    .orderBy(sql`random()`)
    .limit(1);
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
