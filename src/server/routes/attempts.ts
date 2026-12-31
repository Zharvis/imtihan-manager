import { zValidator } from "@hono/zod-validator";
import { and, eq, isNotNull } from "drizzle-orm";
import { Hono, type Context } from "hono";
import {
  attemptFilterSchema,
  drawParamSchema,
  scoreSchema,
  slotParamSchema,
  startAttemptSchema,
} from "../../shared/schemas/attempt.js";
import { idSchema } from "../../shared/schemas/common.js";
import { applyScore } from "../../shared/scoring.js";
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
import {
  drawSlot,
  getOpenDraw,
  ownedDraw,
  replaceNumber,
  rerollDraw,
} from "../draws.js";
import { ApiError, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { listAttempts, loadAttempt } from "../results.js";

const ownedAttempt = (c: Context<TenantEnv>, id: string) =>
  and(
    eq(attempts.id, id),
    eq(attempts.organizationId, c.get("organizationId")),
  );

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
        const draw = await db.transaction(async (tx) =>
          drawSlot(tx, await lockOwnOpenAttempt(tx, c, id), slotId),
        );
        return c.json(draw, 201);
      },
    )
    .post(
      "/:id/draws/:drawId/reroll",
      zValidator("param", drawParamSchema),
      async (c) => {
        const { id, drawId } = c.req.valid("param");
        const draw = await db.transaction(async (tx) =>
          rerollDraw(tx, await lockOwnOpenAttempt(tx, c, id), drawId),
        );
        return c.json(draw, 201);
      },
    )
    .post(
      "/:id/draws/:drawId/replace-number",
      zValidator("param", drawParamSchema),
      async (c) => {
        const { id, drawId } = c.req.valid("param");
        const saved = await db.transaction(async (tx) =>
          replaceNumber(tx, await lockOwnOpenAttempt(tx, c, id), drawId),
        );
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
          const draw = await getOpenDraw(tx, attempt, drawId);
          const { revision, ...input } = c.req.valid("json");
          if (revision !== draw.revision) {
            throw new ApiError(409, "draw_changed");
          }
          const score = applyScore(draw, input);
          if (!score) throw new ApiError(400, "invalid_score");
          const [row] = await tx
            .update(draws)
            .set(score)
            .where(ownedDraw(attempt, drawId))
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
          .where(ownedAttempt(c, id));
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
          .where(ownedAttempt(c, id));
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
            .where(ownedAttempt(c, id));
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
            .where(ownedAttempt(c, id));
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
          .where(ownedAttempt(c, id));
      });
      return c.json({ id });
    });
}
