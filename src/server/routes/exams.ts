import { zValidator } from "@hono/zod-validator";
import { and, count, countDistinct, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { archiveSchema, idSchema } from "../../shared/schemas/common.js";
import {
  examDraftSchema,
  examFilterSchema,
  newExamSchema,
} from "../../shared/schemas/exam.js";
import { isFixed, isLinked } from "../../shared/slot-kinds.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import {
  attempts,
  classes,
  examClasses,
  examSections,
  examSlots,
  exams,
  linkSets,
  questions,
  questionSets,
  slotLinks,
  slotQuestions,
  students,
} from "../db/schema.js";
import { ApiError, deleteUnused, notFound } from "../errors.js";
import {
  assertCanFill,
  checkExam,
  groupSlots,
  loadClassIds,
  loadLinkSets,
  loadSections,
  loadSlotQuestions,
  lockSetsOfExam,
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

  async function assertReferences(
    organizationId: string,
    classIds: string[],
    questionIds: string[],
    setIds: string[],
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
    if (questionIds.length > 0) {
      const [row] = await db
        .select({ found: count() })
        .from(questions)
        .where(
          and(
            eq(questions.organizationId, organizationId),
            inArray(questions.id, questionIds),
            isNull(questions.setId),
          ),
        );
      if (row!.found !== questionIds.length) {
        throw new ApiError(400, "invalid_reference");
      }
    }
    if (setIds.length > 0) {
      const [row] = await db
        .select({ found: count() })
        .from(questionSets)
        .where(
          and(
            eq(questionSets.organizationId, organizationId),
            inArray(questionSets.id, setIds),
          ),
        );
      if (row!.found !== setIds.length) {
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
      const [classIds, sections, picked, pickedSets] = await Promise.all([
        loadClassIds(db, organizationId, id),
        loadSections(db, organizationId, id),
        loadSlotQuestions(db, organizationId, id),
        loadLinkSets(db, organizationId, id),
      ]);
      return c.json({
        ...exam,
        classIds,
        sections: sections.map((section) => ({
          ...section,
          slots: groupSlots(section.slots).map(({ linkId, slots }) => {
            if (linkId !== null) {
              return {
                id: linkId,
                linkedPoints: slots.map(({ minPoints, maxPoints }) => ({
                  minPoints,
                  maxPoints,
                })),
                sets: pickedSets(linkId),
              };
            }
            const slot = slots[0]!;
            const { id, minPoints, maxPoints } = slot;
            return isFixed(slot)
              ? { id, minPoints, maxPoints, heading: slot.heading }
              : { id, minPoints, maxPoints, questions: picked(id) };
          }),
        })),
      });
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
        const questionIds = new Set(
          sections.flatMap(({ slots }) =>
            slots.flatMap((slot) =>
              isLinked(slot) || isFixed(slot) ? [] : slot.questionIds,
            ),
          ),
        );
        const setIds = new Set(
          sections.flatMap(({ slots }) =>
            slots.flatMap((slot) => (isLinked(slot) ? slot.setIds : [])),
          ),
        );
        await assertReferences(
          organizationId,
          classIds,
          [...questionIds],
          [...setIds],
        );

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
            let slotPosition = 0;
            for (const slot of section.slots) {
              if (isLinked(slot)) {
                const [link] = await tx
                  .insert(slotLinks)
                  .values({ organizationId, sectionId: row!.id })
                  .returning({ id: slotLinks.id });
                const linkId = link!.id;
                for (const { minPoints, maxPoints } of slot.linkedPoints) {
                  await tx.insert(examSlots).values({
                    organizationId,
                    sectionId: row!.id,
                    linkId,
                    position: slotPosition++,
                    minPoints,
                    maxPoints,
                  });
                }
                if (slot.setIds.length > 0) {
                  await tx
                    .insert(linkSets)
                    .values(
                      slot.setIds.map((setId) => ({
                        organizationId,
                        linkId,
                        setId,
                      })),
                    );
                }
                continue;
              }
              const [slotRow] = await tx
                .insert(examSlots)
                .values({
                  organizationId,
                  sectionId: row!.id,
                  position: slotPosition++,
                  heading: isFixed(slot) ? slot.heading : null,
                  minPoints: slot.minPoints,
                  maxPoints: slot.maxPoints,
                })
                .returning({ id: examSlots.id });
              if (!isFixed(slot) && slot.questionIds.length > 0) {
                await tx.insert(slotQuestions).values(
                  slot.questionIds.map((questionId) => ({
                    organizationId,
                    slotId: slotRow!.id,
                    questionId,
                  })),
                );
              }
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
          await lockSetsOfExam(tx, organizationId, id);
          const { problems } = await checkExam(tx, organizationId, id);
          if (problems.length > 0) throw new ApiError(409, "exam_not_ready");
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
