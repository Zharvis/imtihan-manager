import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { PgInsertValue } from "drizzle-orm/pg-core";
import { fixedSlotsOf } from "../shared/fixed-slots.js";
import type { NumberRange } from "../shared/number-question.js";
import { setName } from "../shared/schemas/question-set.js";
import { isFixed, isNumberSlot } from "../shared/slot-kinds.js";
import type { Database } from "./db/index.js";
import {
  draws,
  examSections,
  examSlots,
  questions,
  questionSets,
} from "./db/schema.js";
import { ApiError, notFound } from "./errors.js";
import { loadSections } from "./exam-structure.js";
import { loadCriteria } from "./question-bank.js";
import {
  selectNewNumber,
  selectNumber,
  selectQuestion,
  selectSet,
  selectSlotNumber,
  type Attempt,
} from "./question-selection.js";

// What an attempt asks. Pass each function an attempt that the transaction has
// locked, so draws happen one at a time.

type Draw = typeof draws.$inferSelect;

/** Draws for a slot that has no open draw. Linked slots are filled together. */
export async function drawSlot(tx: Database, attempt: Attempt, slotId: string) {
  const [current] = await tx
    .select({ id: draws.id })
    .from(draws)
    .where(
      and(
        eq(draws.attemptId, attempt.id),
        eq(draws.organizationId, attempt.organizationId),
        eq(draws.slotId, slotId),
        eq(draws.status, "open"),
      ),
    );
  if (current) throw new ApiError(409, "already_drawn");
  const slot = await loadSlot(tx, attempt, slotId);
  if (isFixed(slot)) {
    return insertDraw(tx, {
      ...slotValues(attempt, slot),
      questionText: slot.heading,
      criteria: [],
    });
  }
  if (isNumberSlot(slot)) {
    return insertDraw(tx, {
      ...slotValues(attempt, slot),
      questionText: slot.numberText,
      minNumber: slot.minNumber,
      maxNumber: slot.maxNumber,
      number: await selectSlotNumber(tx, attempt, slot),
      criteria: [],
    });
  }
  return askFromBank(tx, attempt, slot, { isReroll: false });
}

/** Replaces an open draw, or those of its whole set, with new ones. */
export async function rerollDraw(tx: Database, attempt: Attempt, drawId: string) {
  const draw = await getOpenDraw(tx, attempt, drawId);
  const slot = await loadSlot(tx, attempt, draw.slotId);
  if (isFixed(slot)) throw new ApiError(409, "fixed_slot");
  // Only its number can be replaced, in place.
  if (isNumberSlot(slot)) throw new ApiError(409, "number_slot");
  await closeDraw(tx, attempt, draw);
  const drawn = await askFromBank(tx, attempt, slot, { isReroll: true });
  await clearFixedSlots(tx, attempt, slot.id);
  return drawn;
}

/**
 * Gives an open draw another number. Changes the draw in place, because an
 * attempt draws a question only once.
 */
export async function replaceNumber(
  tx: Database,
  attempt: Attempt,
  drawId: string,
) {
  const draw = await getOpenDraw(tx, attempt, drawId);
  if (draw.number === null) throw notFound();
  const replacedNumbers = [...draw.replacedNumbers, draw.number];
  const number = await selectNewNumber(tx, attempt, draw, replacedNumbers);
  if (number === undefined) throw new ApiError(409, "no_numbers_left");
  const [row] = await tx
    .update(draws)
    .set({
      number,
      replacedNumbers,
      marks: {},
      points: null,
      note: "",
      revision: nextRevision,
    })
    .where(ownedDraw(attempt, drawId))
    .returning({
      id: draws.id,
      revision: draws.revision,
      number: draws.number,
      replacedNumbers: draws.replacedNumbers,
      marks: draws.marks,
      points: draws.points,
      note: draws.note,
    });
  await clearFixedSlots(tx, attempt, draw.slotId);
  return row!;
}

/** A draw of this attempt. */
export const ownedDraw = (attempt: Attempt, id: string) =>
  and(
    eq(draws.id, id),
    eq(draws.attemptId, attempt.id),
    eq(draws.organizationId, attempt.organizationId),
  );

export async function getOpenDraw(tx: Database, attempt: Attempt, id: string) {
  const [draw] = await tx.select().from(draws).where(ownedDraw(attempt, id));
  if (!draw) throw notFound();
  if (draw.status !== "open") throw new ApiError(409, "draw_closed");
  return draw;
}

const nextRevision = sql`${draws.revision} + 1`;

/** What every draw for a slot starts with. */
function slotValues(
  attempt: Attempt,
  slot: { id: string; minPoints: number; maxPoints: number | null },
) {
  if (slot.maxPoints === null) throw notFound();
  return {
    organizationId: attempt.organizationId,
    attemptId: attempt.id,
    examId: attempt.examId,
    studentId: attempt.studentId,
    slotId: slot.id,
    minPoints: slot.minPoints,
    maxPoints: slot.maxPoints,
  };
}

async function loadSlot(
  tx: Database,
  { organizationId, examId }: Attempt,
  slotId: string,
) {
  const [slot] = await tx
    .select({
      id: examSlots.id,
      minPoints: examSlots.minPoints,
      maxPoints: examSlots.maxPoints,
      linkId: examSlots.linkId,
      heading: examSlots.heading,
      numberText: examSlots.numberText,
      minNumber: examSlots.minNumber,
      maxNumber: examSlots.maxNumber,
    })
    .from(examSlots)
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .where(
      and(
        eq(examSlots.id, slotId),
        eq(examSlots.organizationId, organizationId),
        eq(examSections.examId, examId),
      ),
    );
  if (!slot) throw notFound();
  return slot;
}

type Slot = Awaited<ReturnType<typeof loadSlot>>;

async function insertDraw(
  tx: Database,
  values: PgInsertValue<typeof draws>,
) {
  const [draw] = await tx
    .insert(draws)
    .values(values)
    .returning({ id: draws.id });
  return draw!;
}

/** Asks a question or set that the attempt hasn't had. */
async function askFromBank(
  tx: Database,
  attempt: Attempt,
  slot: Slot,
  options: { isReroll: boolean },
) {
  if (slot.linkId) {
    const setId = await selectSet(tx, attempt, slot.linkId, options);
    if (!setId) throw new ApiError(409, "no_sets_left");
    return askSet(tx, attempt, slot.linkId, setId);
  }
  const question = await selectQuestion(tx, attempt, slot.id, options);
  if (!question) throw new ApiError(409, "no_questions_left");
  return insertDraw(tx, {
    ...slotValues(attempt, slot),
    ...(await copyQuestion(tx, attempt.organizationId, question)),
  });
}

/** Gives each linked slot its question of the set. Returns the first draw. */
async function askSet(
  tx: Database,
  attempt: Attempt,
  linkId: string,
  setId: string,
) {
  const { organizationId } = attempt;
  const { name, slots } = await loadSetForDraw(
    tx,
    organizationId,
    linkId,
    setId,
  );
  const values: PgInsertValue<typeof draws>[] = [];
  for (const [index, slot] of slots.entries()) {
    values.push({
      ...slotValues(attempt, slot),
      ...(await copyQuestion(tx, organizationId, slot.question)),
      setId,
      setTitle: name,
      // The history shows the newest first, so this keeps the set's order.
      drawnAt: sql`now() - ${index}::int * interval '1 microsecond'`,
    });
  }
  const rows = await tx.insert(draws).values(values).returning({ id: draws.id });
  return rows[0]!;
}

/** The linked slots a set fills, and what each draw copies from it. */
async function loadSetForDraw(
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

/** What a draw copies from its question, with a number if it takes one. */
const copyQuestion = async (
  tx: Database,
  organizationId: string,
  question: {
    id: string;
    text: string;
    modelAnswer: string | null;
  } & NumberRange,
) => ({
  questionId: question.id,
  questionText: question.text,
  minNumber: question.minNumber,
  maxNumber: question.maxNumber,
  number: selectNumber(question),
  modelAnswer: question.modelAnswer,
  criteria: await loadCriteria(tx, organizationId, question.id),
});

/** Takes a draw, with the rest of its set, out of what counts. */
async function closeDraw(tx: Database, attempt: Attempt, { id, setId }: Draw) {
  await tx
    .update(draws)
    .set({ status: "rerolled", points: null })
    .where(
      and(
        eq(draws.attemptId, attempt.id),
        eq(draws.organizationId, attempt.organizationId),
        setId ? eq(draws.setId, setId) : eq(draws.id, id),
      ),
    );
}

/** Clears the fixed slots of a question, set or number that's being replaced. */
async function clearFixedSlots(tx: Database, attempt: Attempt, slotId: string) {
  const sections = await loadSections(
    tx,
    attempt.organizationId,
    attempt.examId,
  );
  const slotIds = sections.flatMap(({ slots }) => {
    const slot = slots.find(({ id }) => id === slotId);
    return slot ? fixedSlotsOf(slots, slot).map(({ id }) => id) : [];
  });
  if (slotIds.length === 0) return;
  await tx
    .update(draws)
    .set({ points: null, note: "", revision: nextRevision })
    .where(
      and(
        eq(draws.attemptId, attempt.id),
        eq(draws.organizationId, attempt.organizationId),
        eq(draws.status, "open"),
        inArray(draws.slotId, slotIds),
      ),
    );
}
