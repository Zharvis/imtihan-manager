import { zValidator } from "@hono/zod-validator";
import { and, countDistinct, desc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { Hono } from "hono";
import { archiveSchema, idSchema } from "../../shared/schemas/common.js";
import {
  deleteAttemptsSchema,
  examDraftSchema,
  examFilterSchema,
  newExamSchema,
} from "../../shared/schemas/exam.js";
import { isLinked, isWrittenInExam } from "../../shared/slot-kinds.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import {
  attempts,
  classes,
  examClasses,
  exams,
  questions,
  questionSets,
  students,
} from "../db/schema.js";
import { ApiError, deleteUnused, notFound } from "../errors.js";
import {
  applyMinimumRule,
  assertCanFill,
  checkExam,
  copyStructure,
  loadStructure,
  lockSetsOfExam,
  saveStructure,
} from "../exam-structure.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { sortByName } from "../sort.js";

export function createExamRoutes(auth: Auth, db: Database) {
  const ownedExam = (id: string, organizationId: string) =>
    and(eq(exams.id, id), eq(exams.organizationId, organizationId));

  /**
   * Refuses what isn't the organization's, and keeps the rest from being deleted
   * until this transaction ends. Lock the exam first, as `withdrawal.ts` does.
   * Call this before the exam's old structure is deleted: deleting a class
   * doesn't lock the exam, so it could wait for that while the save waits for
   * the class, a deadlock.
   */
  async function lockReferences(
    tx: Database,
    organizationId: string,
    classIds: string[],
    questionIds: string[],
    setIds: string[],
  ) {
    if (classIds.length > 0) {
      const rows = await tx
        .select({ id: classes.id })
        .from(classes)
        .where(
          and(
            eq(classes.organizationId, organizationId),
            inArray(classes.id, classIds),
          ),
        )
        .for("key share");
      if (rows.length !== classIds.length) {
        throw new ApiError(400, "invalid_reference");
      }
    }
    if (questionIds.length > 0) {
      const rows = await tx
        .select({ id: questions.id })
        .from(questions)
        .where(
          and(
            eq(questions.organizationId, organizationId),
            inArray(questions.id, questionIds),
            isNull(questions.setId),
          ),
        )
        .for("key share");
      if (rows.length !== questionIds.length) {
        throw new ApiError(400, "invalid_reference");
      }
    }
    if (setIds.length > 0) {
      const rows = await tx
        .select({ id: questionSets.id })
        .from(questionSets)
        .where(
          and(
            eq(questionSets.organizationId, organizationId),
            inArray(questionSets.id, setIds),
          ),
        )
        .for("key share");
      if (rows.length !== setIds.length) {
        throw new ApiError(400, "invalid_reference");
      }
    }
  }

  /** Locks the row, so saving and creating the same draft can't interleave. */
  async function lockDraft(tx: Database, id: string, organizationId: string) {
    const [exam] = await tx
      .select({ status: exams.status })
      .from(exams)
      .where(ownedExam(id, organizationId))
      .for("update");
    if (!exam) throw notFound();
    if (exam.status !== "draft") throw new ApiError(409, "exam_locked");
  }

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db))
    // Examiners only see exams they can run.
    .get("/", zValidator("query", examFilterSchema), async (c) => {
      const rows = await db
        .select({ id: exams.id, title: exams.title, status: exams.status })
        .from(exams)
        .where(
          and(
            eq(exams.organizationId, c.get("organizationId")),
            c.get("isAdmin") ? undefined : eq(exams.status, "created"),
            c.req.valid("query").archived === "true"
              ? isNotNull(exams.archivedAt)
              : isNull(exams.archivedAt),
          ),
        )
        .orderBy(desc(exams.createdAt), desc(exams.id));
      return c.json(rows);
    })
    // How many of each exam's current students have finished it, whoever ran it.
    .get("/progress", requireAdmin, async (c) => {
      const organizationId = c.get("organizationId");
      const rows = await db
        .select({
          id: exams.id,
          title: exams.title,
          students: countDistinct(students.id),
          finished: countDistinct(attempts.studentId),
        })
        .from(exams)
        .leftJoin(examClasses, eq(examClasses.examId, exams.id))
        .leftJoin(
          students,
          and(
            eq(students.classId, examClasses.classId),
            isNull(students.archivedAt),
          ),
        )
        .leftJoin(
          attempts,
          and(
            eq(attempts.examId, exams.id),
            eq(attempts.studentId, students.id),
            eq(attempts.status, "finished"),
          ),
        )
        .where(
          and(
            eq(exams.organizationId, organizationId),
            eq(exams.status, "created"),
            isNull(exams.archivedAt),
          ),
        )
        .groupBy(exams.id)
        .orderBy(desc(exams.createdAt), desc(exams.id));
      return c.json(rows);
    })
    .get("/:id/students", zValidator("param", idSchema), async (c) => {
      const organizationId = c.get("organizationId");
      const { id } = c.req.valid("param");
      const [exam] = await db
        .select({ id: exams.id })
        .from(exams)
        .where(
          and(
            ownedExam(id, organizationId),
            eq(exams.status, "created"),
            isNull(exams.archivedAt),
          ),
        );
      if (!exam) throw notFound();
      const rows = await db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          studentNumber: students.studentNumber,
          classId: students.classId,
          className: classes.name,
        })
        .from(students)
        .innerJoin(classes, eq(classes.id, students.classId))
        .innerJoin(examClasses, eq(examClasses.classId, students.classId))
        .where(
          and(
            eq(examClasses.examId, id),
            eq(students.organizationId, organizationId),
            isNull(students.archivedAt),
          ),
        );
      return c.json(
        sortByName(
          rows,
          (row) => `${row.className} ${row.firstName} ${row.lastName}`,
        ),
      );
    })
    .get("/:id", requireAdmin, zValidator("param", idSchema), async (c) => {
      const organizationId = c.get("organizationId");
      const { id } = c.req.valid("param");
      const [exam] = await db
        .select({
          id: exams.id,
          title: exams.title,
          status: exams.status,
          archivedAt: exams.archivedAt,
        })
        .from(exams)
        .where(ownedExam(id, organizationId));
      if (!exam) throw notFound();
      const structure = await loadStructure(db, organizationId, id);
      return c.json({ ...exam, ...structure });
    })
    .get(
      "/:id/check",
      requireAdmin,
      zValidator("param", idSchema),
      async (c) => {
        const organizationId = c.get("organizationId");
        const { id } = c.req.valid("param");
        const [exam] = await db
          .select({ id: exams.id })
          .from(exams)
          .where(ownedExam(id, organizationId));
        if (!exam) throw notFound();
        return c.json(await checkExam(db, organizationId, id));
      },
    )
    .post("/", requireAdmin, zValidator("json", newExamSchema), async (c) => {
      const [row] = await db
        .insert(exams)
        .values({
          title: c.req.valid("json").title,
          organizationId: c.get("organizationId"),
        })
        .returning({ id: exams.id });
      return c.json(row!, 201);
    })
    .put(
      "/:id",
      requireAdmin,
      zValidator("param", idSchema),
      zValidator("json", examDraftSchema),
      async (c) => {
        const { title, ...structure } = c.req.valid("json");
        const { classIds, sections } = structure;
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        const questionIds = new Set(
          sections.flatMap(({ slots }) =>
            slots.flatMap((slot) =>
              isLinked(slot) || isWrittenInExam(slot)
                ? []
                : slot.questionIds,
            ),
          ),
        );
        const setIds = new Set(
          sections.flatMap(({ slots }) =>
            slots.flatMap((slot) => (isLinked(slot) ? slot.setIds : [])),
          ),
        );
        await db.transaction(async (tx) => {
          await lockDraft(tx, id, organizationId);
          await lockReferences(
            tx,
            organizationId,
            classIds,
            [...questionIds],
            [...setIds],
          );
          await tx
            .update(exams)
            .set({ title })
            .where(ownedExam(id, organizationId));
          await saveStructure(tx, organizationId, id, structure);
        });
        return c.json({ id });
      },
    )
    // A new draft with the exam's classes, sections and slots, but no attempts.
    .post(
      "/:id/copy",
      requireAdmin,
      zValidator("param", idSchema),
      zValidator("json", newExamSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        const copy = await db.transaction(async (tx) => {
          // Keeps a draft from being saved, and its questions from being
          // withdrawn, while it's read.
          const [source] = await tx
            .select({ id: exams.id })
            .from(exams)
            .where(ownedExam(id, organizationId))
            .for("share");
          if (!source) throw notFound();
          const [row] = await tx
            .insert(exams)
            .values({ title: c.req.valid("json").title, organizationId })
            .returning({ id: exams.id });
          await copyStructure(tx, organizationId, id, row!.id);
          return row!;
        });
        return c.json(copy, 201);
      },
    )
    // Locks the structure and makes the exam available to examiners.
    .post(
      "/:id/create",
      requireAdmin,
      zValidator("param", idSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        await db.transaction(async (tx) => {
          await lockDraft(tx, id, organizationId);
          await lockSetsOfExam(tx, organizationId, id);
          const { problems } = await checkExam(tx, organizationId, id);
          if (problems.length > 0) throw new ApiError(409, "exam_not_ready");
          await applyMinimumRule(tx, organizationId, id);
          await tx
            .update(exams)
            .set({ status: "created" })
            .where(ownedExam(id, organizationId));
        });
        return c.json({ id });
      },
    )
    .put(
      "/:id/archived",
      requireAdmin,
      zValidator("param", idSchema),
      zValidator("json", archiveSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const { archived } = c.req.valid("json");
        const organizationId = c.get("organizationId");
        const row = await db.transaction(async (tx) => {
          const [updated] = await tx
            .update(exams)
            .set({ archivedAt: archived ? new Date() : null })
            .where(ownedExam(id, organizationId))
            .returning({
              id: exams.id,
              archivedAt: exams.archivedAt,
              status: exams.status,
            });
          if (!updated) throw notFound();
          // Questions can be archived freely while the exam is.
          if (!archived && updated.status === "created") {
            const error = new ApiError(409, "exam_cannot_fill");
            await assertCanFill(tx, organizationId, id, error);
          }
          return { id: updated.id, archivedAt: updated.archivedAt };
        });
        return c.json(row);
      },
    )
    // Unfinished attempts stay. The delete locks each row before it checks the
    // status, so one reopened at the same moment stays too.
    .post(
      "/:id/delete-attempts",
      requireAdmin,
      zValidator("param", idSchema),
      zValidator("json", deleteAttemptsSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        const [exam] = await db
          .select({ id: exams.id })
          .from(exams)
          .where(ownedExam(id, organizationId));
        if (!exam) throw notFound();
        const rows = await db
          .delete(attempts)
          .where(
            and(
              eq(attempts.examId, id),
              eq(attempts.organizationId, organizationId),
              inArray(attempts.id, c.req.valid("json").ids),
              ne(attempts.status, "in_progress"),
            ),
          )
          .returning({ id: attempts.id });
        return c.json({ ids: rows.map((row) => row.id) });
      },
    )
    .delete("/:id", requireAdmin, zValidator("param", idSchema), async (c) => {
      const [row] = await deleteUnused(() =>
        db
          .delete(exams)
          .where(ownedExam(c.req.valid("param").id, c.get("organizationId")))
          .returning({ id: exams.id }),
      );
      if (!row) throw notFound();
      return c.json(row);
    });
}
