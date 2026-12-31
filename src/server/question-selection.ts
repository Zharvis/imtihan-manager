import { randomInt } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { DrawStatus } from "../shared/schemas/attempt.js";
import type { NumberRange } from "../shared/number-question.js";
import type { Database } from "./db/index.js";
import {
  attempts,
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

export type Attempt = typeof attempts.$inferSelect;

/**
 * The rule for which question a student gets: a random active one picked for
 * the slot that this attempt hasn't drawn yet, and that leaves the slots still
 * empty as many questions as they had. Undefined when there is none.
 */
export async function selectQuestion(
  db: Database,
  { id: attemptId, organizationId, examId }: Attempt,
  slotId: string,
  { isReroll }: { isReroll: boolean },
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

  const chosen = chooseOption({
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
  { id: attemptId, organizationId, examId }: Attempt,
  linkId: string,
  { isReroll }: { isReroll: boolean },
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
  return chooseOption({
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
 * option. Pass `picked` in random order, and `isReroll` if the slot is losing
 * the one it had.
 */
export function chooseOption({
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
async function loadAskedNumbers(
  db: Database,
  { organizationId, id }: Attempt,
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

/** The number for a number slot's draw. */
export async function selectSlotNumber(
  db: Database,
  attempt: Attempt,
  slot: NumberRange & { numberText: string },
) {
  const asked = await loadAskedNumbers(db, attempt, slot.numberText);
  // A range smaller than the slots that share it has to repeat one.
  return selectNumber(slot, asked) ?? selectNumber(slot);
}

/**
 * Another number for a draw, which it didn't have before. Undefined when none
 * is left. It repeats another slot's only if there is no other.
 */
export async function selectNewNumber(
  db: Database,
  attempt: Attempt,
  draw: NumberRange & {
    questionId: string | null;
    questionText: string;
  },
  replacedNumbers: number[],
) {
  const asked =
    draw.questionId === null
      ? await loadAskedNumbers(db, attempt, draw.questionText)
      : replacedNumbers;
  return selectNumber(draw, asked) ?? selectNumber(draw, replacedNumbers);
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
