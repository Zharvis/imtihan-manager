import { randomInt } from "node:crypto";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { DrawStatus } from "../shared/schemas/attempt.js";
import type { NumberRange } from "../shared/number-question.js";
import type { Criterion } from "../shared/scoring.js";
import type { Database } from "./db/index.js";
import {
  criteria,
  draws,
  examSections,
  examSlots,
  linkSets,
  questions,
  questionSets,
  slotLinks,
  slotQuestions,
} from "./db/schema.js";
import { matchSlots } from "./slot-matching.js";

interface SelectionContext {
  organizationId: string;
  attemptId: string;
  examId: string;
  studentId: string;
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
  { organizationId, attemptId, examId, slotId, isReroll }: SelectionContext & { slotId: string },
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

  const chosen = choose({
    picked: picked.map((row) => ({ slot: row.slotId, option: row.questionId })),
    draws: attemptDraws.flatMap(({ slotId, questionId, status }) =>
      questionId ? [{ slot: slotId, option: questionId, status }] : [],
    ),
    slot: slotId,
    isReroll,
  });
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

/** The same rule for linked slots, which get a whole question set. */
export async function selectSet(
  db: Database,
  {
    organizationId,
    attemptId,
    examId,
    linkId,
    isReroll,
  }: SelectionContext & { linkId: string },
) {
  const attemptDraws = await db
    .select({
      linkId: examSlots.linkId,
      setId: draws.setId,
      status: draws.status,
    })
    .from(draws)
    .innerJoin(examSlots, eq(examSlots.id, draws.slotId))
    .where(
      and(
        eq(draws.attemptId, attemptId),
        eq(draws.organizationId, organizationId),
      ),
    );
  const picked = await db
    .select({ slot: linkSets.linkId, option: linkSets.setId })
    .from(linkSets)
    .innerJoin(questionSets, eq(questionSets.id, linkSets.setId))
    .innerJoin(slotLinks, eq(slotLinks.id, linkSets.linkId))
    .innerJoin(examSections, eq(examSections.id, slotLinks.sectionId))
    .where(
      and(
        eq(examSections.examId, examId),
        eq(linkSets.organizationId, organizationId),
        isNull(questionSets.archivedAt),
      ),
    )
    .orderBy(sql`random()`);
  return choose({
    picked,
    draws: attemptDraws.flatMap((draw) =>
      draw.linkId && draw.setId
        ? [{ slot: draw.linkId, option: draw.setId, status: draw.status }]
        : [],
    ),
    slot: linkId,
    isReroll,
  });
}

/**
 * The first option for the slot that wasn't drawn before and takes nothing the
 * other empty slots need. Linked slots count as one slot, and a set as one
 * option. Pass `picked` in random order.
 */
function choose({
  picked,
  draws: attemptDraws,
  slot,
  isReroll,
}: {
  picked: { slot: string; option: string }[];
  draws: { slot: string; option: string; status: DrawStatus }[];
  slot: string;
  isReroll: boolean;
}) {
  const drawn = new Set(attemptDraws.map(({ option }) => option));
  const filled = new Set(
    attemptDraws
      .filter(({ status }) => status === "open" || status === "scored")
      .map((draw) => draw.slot),
  );
  const undrawn = picked.filter(({ option }) => !drawn.has(option));
  const candidates = undrawn
    .filter((row) => row.slot === slot)
    .map(({ option }) => option);
  const others = [
    ...Map.groupBy(
      undrawn.filter((row) => row.slot !== slot && !filled.has(row.slot)),
      (row) => row.slot,
    ).values(),
  ].map((rows) => rows.map(({ option }) => option));

  const fillable = matchSlots(others).filled;
  const harmless = candidates.find(
    (candidate) =>
      matchSlots(others.map((ids) => ids.filter((id) => id !== candidate)))
        .filled === fillable,
  );
  // Only when something was archived mid-attempt can an empty slot have none
  // that is harmless. One of the slots goes without either way.
  return harmless ?? (isReroll ? undefined : candidates[0]);
}

/**
 * What this attempt already asked with a number slot's text. Slots with the
 * same text ask the same question, which shouldn't repeat a number.
 */
export async function loadAskedNumbers(
  db: Database,
  { organizationId, id }: { organizationId: string; id: string },
  text: string,
) {
  const rows = await db
    .select({ number: draws.number, replacedNumbers: draws.replacedNumbers })
    .from(draws)
    .where(
      and(
        eq(draws.attemptId, id),
        eq(draws.organizationId, organizationId),
        isNull(draws.questionId),
        eq(draws.questionText, text),
      ),
    );
  return rows.flatMap(({ number, replacedNumbers }) =>
    number === null ? replacedNumbers : [...replacedNumbers, number],
  );
}

/**
 * A random number from the range that wasn't used yet. Undefined when none is
 * left, and null for a question that takes no number.
 */
export function selectNumber(
  { minNumber, maxNumber }: NumberRange,
  used: number[] = [],
) {
  if (minNumber === null || maxNumber === null) return null;
  const skipped = [...new Set(used)]
    .filter((number) => number >= minNumber && number <= maxNumber)
    .toSorted((a, b) => a - b);
  const left = maxNumber - minNumber + 1 - skipped.length;
  if (left <= 0) return undefined;
  // Counts through the unused ones, by stepping over each used one below it.
  let number = minNumber + randomInt(left);
  for (const other of skipped) {
    if (other <= number) number++;
  }
  return number;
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
