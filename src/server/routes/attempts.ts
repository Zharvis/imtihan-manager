import { zValidator } from "@hono/zod-validator";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { PgInsertValue } from "drizzle-orm/pg-core";
import { Hono, type Context } from "hono";
import {
  attemptFilterSchema,
  drawParamSchema,
  scoreSchema,
  slotParamSchema,
  startAttemptSchema,
} from "../../shared/schemas/attempt.js";
import { idSchema } from "../../shared/schemas/common.js";
import { fixedSlotsOf } from "../../shared/fixed-slots.js";
import { isFixed, isNumberSlot } from "../../shared/slot-kinds.js";
import { applyScore } from "../../shared/scoring.js";
import type { NumberRange } from "../../shared/number-question.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import {
  attemptReopenings,
  attempts,
  attemptTakeovers,
  draws,
  examClasses,
  examSections,
  examSlots,
  exams,
  students,
} from "../db/schema.js";
import { ApiError, notFound } from "../errors.js";
import { loadSections } from "../exam-structure.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import {
  loadAskedNumbers,
  loadCriteria,
  selectNumber,
  selectQuestion,
  selectSet,
} from "../question-selection.js";
import { loadSetForDraw } from "../question-sets.js";
import { listAttempts, loadAttempt } from "../results.js";

type Attempt = typeof attempts.$inferSelect;
type Draw = typeof draws.$inferSelect;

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

export function createAttemptRoutes(auth: Auth, db: Database) {
  /** Admins see every attempt in the organization, examiners the ones they ran. */
  const visibleAttempts = (c: Context<TenantEnv>) =>
    and(
      eq(attempts.organizationId, c.get("organizationId")),
      c.get("isAdmin") ? undefined : eq(attempts.examinerId, c.get("userId")),
    );

  /** Locks the attempt, so draws, scores and finishing happen one at a time. */
  async function lockAttempt(tx: Database, c: Context<TenantEnv>, id: string) {
    const [attempt] = await tx
      .select()
      .from(attempts)
      .where(and(eq(attempts.id, id), visibleAttempts(c)))
      .for("update");
    if (!attempt) throw notFound();
    return attempt;
  }

  async function lockOwnOpenAttempt(
    tx: Database,
    c: Context<TenantEnv>,
    id: string,
  ) {
    const attempt = await lockAttempt(tx, c, id);
    if (attempt.examinerId !== c.get("userId")) {
      throw new ApiError(403, "not_your_attempt");
    }
    if (attempt.status !== "in_progress") {
      throw new ApiError(409, "attempt_closed");
    }
    return attempt;
  }

  const ownedDraw = (id: string, attempt: Attempt) =>
    and(
      eq(draws.id, id),
      eq(draws.attemptId, attempt.id),
      eq(draws.organizationId, attempt.organizationId),
    );

  async function getOpenDraw(tx: Database, id: string, attempt: Attempt) {
    const [draw] = await tx.select().from(draws).where(ownedDraw(id, attempt));
    if (!draw) throw notFound();
    if (draw.status !== "open") throw new ApiError(409, "draw_closed");
    return draw;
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

  /** Pass the draw being replaced on a reroll. Linked slots are filled together. */
  async function drawQuestion(
    tx: Database,
    attempt: Attempt,
    slotId: string,
    replaced?: Draw,
  ) {
    const { organizationId } = attempt;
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
          eq(examSections.examId, attempt.examId),
        ),
      );
    if (!slot) throw notFound();
    const values = slotValues(attempt, slot);
    if (isFixed(slot)) {
      if (replaced) throw new ApiError(409, "fixed_slot");
      const [draw] = await tx
        .insert(draws)
        .values({ ...values, questionText: slot.heading, criteria: [] })
        .returning({ id: draws.id });
      return draw!;
    }
    if (isNumberSlot(slot)) {
      // Only its number can be replaced, in place.
      if (replaced) throw new ApiError(409, "number_slot");
      const { numberText, minNumber, maxNumber } = slot;
      const asked = await loadAskedNumbers(tx, attempt, numberText);
      const [draw] = await tx
        .insert(draws)
        .values({
          ...values,
          questionText: numberText,
          minNumber,
          maxNumber,
          // A range smaller than the slots that share it has to repeat one.
          number: selectNumber(slot, asked) ?? selectNumber(slot),
          criteria: [],
        })
        .returning({ id: draws.id });
      return draw!;
    }

    const context = {
      organizationId,
      attemptId: attempt.id,
      examId: attempt.examId,
      studentId: attempt.studentId,
      isReroll: replaced !== undefined,
    };
    if (slot.linkId) {
      const setId = await selectSet(tx, { ...context, linkId: slot.linkId });
      if (!setId) throw new ApiError(409, "no_sets_left");
      return drawSet(tx, attempt, slot.linkId, setId, replaced);
    }
    const question = await selectQuestion(tx, { ...context, slotId });
    if (!question) throw new ApiError(409, "no_questions_left");

    if (replaced) {
      await tx
        .update(draws)
        .set({ status: "rerolled", points: null })
        .where(ownedDraw(replaced.id, attempt));
    }
    const [draw] = await tx
      .insert(draws)
      .values({
        ...values,
        ...(await copyQuestion(tx, organizationId, question)),
      })
      .returning({ id: draws.id });
    return draw!;
  }

  /** Gives each linked slot its question of the set. Returns the first draw. */
  async function drawSet(
    tx: Database,
    attempt: Attempt,
    linkId: string,
    setId: string,
    replaced?: Draw,
  ) {
    const { organizationId } = attempt;
    if (replaced?.setId) {
      await tx
        .update(draws)
        .set({ status: "rerolled", points: null })
        .where(
          and(
            eq(draws.attemptId, attempt.id),
            eq(draws.organizationId, organizationId),
            eq(draws.setId, replaced.setId),
          ),
        );
    }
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
    const rows = await tx
      .insert(draws)
      .values(values)
      .returning({ id: draws.id });
    return rows[0]!;
  }

  /** Clears the fixed slots of a question or set that's being replaced. */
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

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db))
    .get("/", zValidator("query", attemptFilterSchema), async (c) => {
      const { status, mine, examId } = c.req.valid("query");
      const rows = await listAttempts(
        db,
        and(
          visibleAttempts(c),
          status ? eq(attempts.status, status) : undefined,
          mine ? eq(attempts.examinerId, c.get("userId")) : undefined,
          examId ? eq(attempts.examId, examId) : undefined,
        ),
      );
      return c.json(rows);
    })
    .get("/:id", zValidator("param", idSchema), async (c) => {
      const attempt = await loadAttempt(
        db,
        c.get("organizationId"),
        and(eq(attempts.id, c.req.valid("param").id), visibleAttempts(c)),
      );
      if (!attempt) throw notFound();
      return c.json(attempt);
    })
    .post("/", zValidator("json", startAttemptSchema), async (c) => {
      const { examId, studentId } = c.req.valid("json");
      const organizationId = c.get("organizationId");
      const [[exam], [student]] = await Promise.all([
        db
          .select({ status: exams.status, archivedAt: exams.archivedAt })
          .from(exams)
          .where(
            and(eq(exams.id, examId), eq(exams.organizationId, organizationId)),
          ),
        db
          .select({
            examId: examClasses.examId,
            archivedAt: students.archivedAt,
          })
          .from(students)
          .leftJoin(
            examClasses,
            and(
              eq(examClasses.classId, students.classId),
              eq(examClasses.examId, examId),
            ),
          )
          .where(
            and(
              eq(students.id, studentId),
              eq(students.organizationId, organizationId),
            ),
          ),
      ]);
      if (!exam || !student) throw notFound();
      if (exam.status !== "created" || exam.archivedAt) {
        throw new ApiError(409, "exam_not_available");
      }
      if (student.archivedAt) throw new ApiError(409, "student_archived");
      if (!student.examId) throw new ApiError(409, "student_not_in_exam");
      const [attempt] = await db
        .insert(attempts)
        .values({ organizationId, examId, studentId, examinerId: c.get("userId") })
        .returning({ id: attempts.id });
      return c.json(attempt!, 201);
    })
    .post(
      "/:id/slots/:slotId/draw",
      zValidator("param", slotParamSchema),
      async (c) => {
        const { id, slotId } = c.req.valid("param");
        const draw = await db.transaction(async (tx) => {
          const attempt = await lockOwnOpenAttempt(tx, c, id);
          const [current] = await tx
            .select({ id: draws.id })
            .from(draws)
            .where(
              and(
                eq(draws.attemptId, id),
                eq(draws.organizationId, attempt.organizationId),
                eq(draws.slotId, slotId),
                eq(draws.status, "open"),
              ),
            );
          if (current) throw new ApiError(409, "already_drawn");
          return drawQuestion(tx, attempt, slotId);
        });
        return c.json(draw, 201);
      },
    )
    .post(
      "/:id/draws/:drawId/reroll",
      zValidator("param", drawParamSchema),
      async (c) => {
        const { id, drawId } = c.req.valid("param");
        const draw = await db.transaction(async (tx) => {
          const attempt = await lockOwnOpenAttempt(tx, c, id);
          const replaced = await getOpenDraw(tx, drawId, attempt);
          const drawn = await drawQuestion(
            tx,
            attempt,
            replaced.slotId,
            replaced,
          );
          await clearFixedSlots(tx, attempt, replaced.slotId);
          return drawn;
        });
        return c.json(draw, 201);
      },
    )
    // Changes the draw in place, because an attempt draws a question only once.
    .post(
      "/:id/draws/:drawId/replace-number",
      zValidator("param", drawParamSchema),
      async (c) => {
        const { id, drawId } = c.req.valid("param");
        const saved = await db.transaction(async (tx) => {
          const attempt = await lockOwnOpenAttempt(tx, c, id);
          const draw = await getOpenDraw(tx, drawId, attempt);
          if (draw.number === null) throw notFound();
          const replacedNumbers = [...draw.replacedNumbers, draw.number];
          const asked =
            draw.questionId === null
              ? await loadAskedNumbers(tx, attempt, draw.questionText)
              : replacedNumbers;
          const number =
            selectNumber(draw, asked) ?? selectNumber(draw, replacedNumbers);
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
            .where(ownedDraw(drawId, attempt))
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
        });
        return c.json(saved);
      },
    )
    .patch(
      "/:id/draws/:drawId",
      zValidator("param", drawParamSchema),
      zValidator("json", scoreSchema),
      async (c) => {
        const { id, drawId } = c.req.valid("param");
        const saved = await db.transaction(async (tx) => {
          const attempt = await lockOwnOpenAttempt(tx, c, id);
          const draw = await getOpenDraw(tx, drawId, attempt);
          const { revision, ...input } = c.req.valid("json");
          if (revision !== draw.revision) {
            throw new ApiError(409, "draw_changed");
          }
          const score = applyScore(draw, input);
          if (!score) throw new ApiError(400, "invalid_score");
          const [row] = await tx
            .update(draws)
            .set(score)
            .where(ownedDraw(drawId, attempt))
            .returning({
              id: draws.id,
              marks: draws.marks,
              points: draws.points,
              note: draws.note,
            });
          return row!;
        });
        return c.json(saved);
      },
    )
    .post("/:id/finish", zValidator("param", idSchema), async (c) => {
      const { id } = c.req.valid("param");
      await db.transaction(async (tx) => {
        const attempt = await lockOwnOpenAttempt(tx, c, id);
        const { organizationId } = attempt;
        const slots = await tx
          .select({ id: examSlots.id })
          .from(examSlots)
          .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
          .where(
            and(
              eq(examSections.examId, attempt.examId),
              eq(examSlots.organizationId, organizationId),
            ),
          );
        const scored = await tx
          .update(draws)
          .set({ status: "scored" })
          .where(
            and(
              eq(draws.attemptId, id),
              eq(draws.organizationId, organizationId),
              eq(draws.status, "open"),
              isNotNull(draws.points),
            ),
          )
          .returning({ id: draws.id });
        // Each slot has at most one open draw, so equal counts mean all are scored.
        if (scored.length !== slots.length) {
          throw new ApiError(409, "attempt_incomplete");
        }
        await tx
          .update(attempts)
          .set({ status: "finished", finishedAt: new Date() })
          .where(eq(attempts.id, id));
      });
      return c.json({ id });
    })
    .post("/:id/cancel", zValidator("param", idSchema), async (c) => {
      const { id } = c.req.valid("param");
      await db.transaction(async (tx) => {
        const attempt = await lockOwnOpenAttempt(tx, c, id);
        await tx
          .update(draws)
          .set({ status: "cancelled", points: null })
          .where(
            and(
              eq(draws.attemptId, id),
              eq(draws.organizationId, attempt.organizationId),
              eq(draws.status, "open"),
            ),
          );
        await tx
          .update(attempts)
          .set({ status: "cancelled", cancelledAt: new Date() })
          .where(eq(attempts.id, id));
      });
      return c.json({ id });
    })
    // For an unfinished attempt whose examiner can't continue it.
    .post(
      "/:id/take-over",
      requireAdmin,
      zValidator("param", idSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const userId = c.get("userId");
        await db.transaction(async (tx) => {
          const attempt = await lockAttempt(tx, c, id);
          if (attempt.status !== "in_progress") {
            throw new ApiError(409, "attempt_closed");
          }
          if (attempt.examinerId === userId) return;
          await tx.insert(attemptTakeovers).values({
            organizationId: attempt.organizationId,
            attemptId: id,
            previousExaminerId: attempt.examinerId,
            userId,
          });
          await tx
            .update(attempts)
            .set({ examinerId: userId })
            .where(eq(attempts.id, id));
        });
        return c.json({ id });
      },
    )
    .post(
      "/:id/reopen",
      requireAdmin,
      zValidator("param", idSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        await db.transaction(async (tx) => {
          const attempt = await lockAttempt(tx, c, id);
          if (attempt.status !== "finished") {
            throw new ApiError(409, "attempt_not_finished");
          }
          const { organizationId } = attempt;
          await tx.insert(attemptReopenings).values({
            organizationId,
            attemptId: id,
            userId: c.get("userId"),
            finishedAt: attempt.finishedAt,
          });
          await tx
            .update(draws)
            .set({ status: "open" })
            .where(
              and(
                eq(draws.attemptId, id),
                eq(draws.organizationId, organizationId),
                eq(draws.status, "scored"),
              ),
            );
          await tx
            .update(attempts)
            .set({ status: "in_progress", finishedAt: null })
            .where(eq(attempts.id, id));
        });
        return c.json({ id });
      },
    )
    // Takes its draws and scores along. An exam without attempts can be deleted.
    .delete("/:id", requireAdmin, zValidator("param", idSchema), async (c) => {
      const { id } = c.req.valid("param");
      await db.transaction(async (tx) => {
        const attempt = await lockAttempt(tx, c, id);
        if (attempt.status === "in_progress") {
          throw new ApiError(409, "attempt_in_progress");
        }
        await tx
          .delete(attempts)
          .where(
            and(
              eq(attempts.id, id),
              eq(attempts.organizationId, attempt.organizationId),
            ),
          );
      });
      return c.json({ id });
    });
}
