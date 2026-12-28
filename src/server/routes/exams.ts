import { zValidator } from "@hono/zod-validator";
import { and, count, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { archiveSchema, idSchema } from "../../shared/schemas/common.js";
import {
  examDraftSchema,
  examFilterSchema,
  newExamSchema,
} from "../../shared/schemas/exam.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import {
  categories,
  classes,
  examClasses,
  examSections,
  examSlots,
  exams,
  students,
} from "../db/schema.js";
import { ApiError, deleteUnused, notFound } from "../errors.js";
import { checkExam, loadClassIds, loadSections } from "../exam-structure.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { sortByName } from "../sort.js";

export function createExamRoutes(auth: Auth, db: Database) {
  const ownedExam = (id: string, organizationId: string) =>
    and(eq(exams.id, id), eq(exams.organizationId, organizationId));

  async function assertReferences(
    organizationId: string,
    classIds: string[],
    categoryIds: string[],
  ) {
    if (classIds.length > 0) {
      const [row] = await db
        .select({ found: count() })
        .from(classes)
        .where(
          and(
            eq(classes.organizationId, organizationId),
            inArray(classes.id, classIds),
          ),
        );
      if (row!.found !== classIds.length) {
        throw new ApiError(400, "invalid_reference");
      }
    }
    if (categoryIds.length > 0) {
      const [row] = await db
        .select({ found: count() })
        .from(categories)
        .where(
          and(
            eq(categories.organizationId, organizationId),
            inArray(categories.id, categoryIds),
          ),
        );
      if (row!.found !== categoryIds.length) {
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
      const [classIds, sections] = await Promise.all([
        loadClassIds(db, organizationId, id),
        loadSections(db, organizationId, id),
      ]);
      return c.json({ ...exam, classIds, sections });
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
        const { title, classIds, sections } = c.req.valid("json");
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        const categoryIds = new Set(
          sections
            .flatMap(({ slots }) => slots.map((slot) => slot.categoryId))
            .filter((categoryId) => categoryId !== null),
        );
        await assertReferences(organizationId, classIds, [...categoryIds]);

        await db.transaction(async (tx) => {
          await lockDraft(tx, id, organizationId);
          await tx
            .update(exams)
            .set({ title })
            .where(ownedExam(id, organizationId));
          await tx
            .delete(examClasses)
            .where(
              and(
                eq(examClasses.examId, id),
                eq(examClasses.organizationId, organizationId),
              ),
            );
          await tx
            .delete(examSections)
            .where(
              and(
                eq(examSections.examId, id),
                eq(examSections.organizationId, organizationId),
              ),
            );
          if (classIds.length > 0) {
            await tx
              .insert(examClasses)
              .values(
                classIds.map((classId) => ({
                  organizationId,
                  examId: id,
                  classId,
                })),
              );
          }
          for (const [position, section] of sections.entries()) {
            const [row] = await tx
              .insert(examSections)
              .values({
                organizationId,
                examId: id,
                position,
                title: section.title,
              })
              .returning({ id: examSections.id });
            if (section.slots.length > 0) {
              await tx.insert(examSlots).values(
                section.slots.map(({ categoryId }, slotPosition) => ({
                  organizationId,
                  sectionId: row!.id,
                  position: slotPosition,
                  categoryId,
                })),
              );
            }
          }
        });
        return c.json({ id });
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
          const { problems } = await checkExam(tx, organizationId, id);
          if (problems.length > 0) throw new ApiError(409, "exam_not_ready");
          const sectionIds = tx
            .select({ id: examSections.id })
            .from(examSections)
            .where(eq(examSections.examId, id));
          await tx
            .update(examSlots)
            .set({ maxPoints: categories.maxPoints })
            .from(categories)
            .where(
              and(
                eq(categories.id, examSlots.categoryId),
                eq(examSlots.organizationId, organizationId),
                inArray(examSlots.sectionId, sectionIds),
              ),
            );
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
        const [row] = await db
          .update(exams)
          .set({ archivedAt: c.req.valid("json").archived ? new Date() : null })
          .where(ownedExam(c.req.valid("param").id, c.get("organizationId")))
          .returning({ id: exams.id, archivedAt: exams.archivedAt });
        if (!row) throw notFound();
        return c.json(row);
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
