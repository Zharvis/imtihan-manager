import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { archiveSchema, idSchema } from "../../shared/schemas/common.js";
import {
  bulkStudentsSchema,
  studentFilterSchema,
  studentSchema,
} from "../../shared/schemas/student.js";
import type { NumberRange } from "../../shared/number-question.js";
import { percentage } from "../../shared/scoring.js";
import type { Auth } from "../auth.js";
import { addStudent, addStudents } from "../add-students.js";
import type { Database } from "../db/index.js";
import { attempts, classes, draws, students } from "../db/schema.js";
import { ApiError, deleteUnused, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { listAttempts } from "../results.js";
import { sortByName } from "../sort.js";

export function createStudentRoutes(auth: Auth, db: Database) {
  const ownedStudent = (id: string, organizationId: string) =>
    and(eq(students.id, id), eq(students.organizationId, organizationId));

  async function assertClass(id: string, organizationId: string) {
    const [row] = await db
      .select({ id: classes.id })
      .from(classes)
      .where(
        and(eq(classes.id, id), eq(classes.organizationId, organizationId)),
      );
    if (!row) throw new ApiError(400, "invalid_reference");
  }

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db))
    .get(
      "/",
      requireAdmin,
      zValidator("query", studentFilterSchema),
      async (c) => {
        const { classId, archived } = c.req.valid("query");
        const rows = await db
          .select()
          .from(students)
          .where(
            and(
              eq(students.organizationId, c.get("organizationId")),
              classId ? eq(students.classId, classId) : undefined,
              archived === "true"
                ? isNotNull(students.archivedAt)
                : isNull(students.archivedAt),
            ),
          );
        return c.json(
          sortByName(rows, (row) => `${row.firstName} ${row.lastName}`),
        );
      },
    )
    // Examiners reach this page too, with only the attempts they ran.
    .get("/:id", zValidator("param", idSchema), async (c) => {
      const organizationId = c.get("organizationId");
      const { id } = c.req.valid("param");
      const [student] = await db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          studentNumber: students.studentNumber,
          archivedAt: students.archivedAt,
          className: classes.name,
        })
        .from(students)
        .innerJoin(classes, eq(classes.id, students.classId))
        .where(ownedStudent(id, organizationId));
      if (!student) throw notFound();

      const visible = and(
        eq(attempts.organizationId, organizationId),
        eq(attempts.studentId, id),
        c.get("isAdmin") ? undefined : eq(attempts.examinerId, c.get("userId")),
      );
      const [studentAttempts, studentDraws] = await Promise.all([
        listAttempts(db, visible),
        db
          .select({
            // The filter below leaves out draws without one.
            questionId: sql<string>`${draws.questionId}`,
            questionText: draws.questionText,
            minNumber: draws.minNumber,
            maxNumber: draws.maxNumber,
            setTitle: draws.setTitle,
            status: draws.status,
            points: draws.points,
            maxPoints: draws.maxPoints,
          })
          .from(draws)
          .innerJoin(attempts, eq(attempts.id, draws.attemptId))
          // Fixed slots aren't questions of the bank.
          .where(and(visible, isNotNull(draws.questionId)))
          .orderBy(desc(draws.drawnAt), desc(draws.id)),
      ]);
      return c.json({
        ...student,
        attempts: studentAttempts,
        questions: summarizeQuestions(studentDraws),
      });
    })
    .post("/", requireAdmin, zValidator("json", studentSchema), async (c) => {
      const values = c.req.valid("json");
      const organizationId = c.get("organizationId");
      await assertClass(values.classId, organizationId);
      return c.json(await addStudent(db, organizationId, values), 201);
    })
    .post(
      "/bulk",
      requireAdmin,
      zValidator("json", bulkStudentsSchema),
      async (c) =>
        c.json(
          await addStudents(db, c.get("organizationId"), c.req.valid("json")),
          201,
        ),
    )
    .put(
      "/:id",
      requireAdmin,
      zValidator("param", idSchema),
      zValidator("json", studentSchema),
      async (c) => {
        const values = c.req.valid("json");
        const organizationId = c.get("organizationId");
        await assertClass(values.classId, organizationId);
        const [row] = await db
          .update(students)
          .set(values)
          .where(ownedStudent(c.req.valid("param").id, organizationId))
          .returning();
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    .put(
      "/:id/archived",
      requireAdmin,
      zValidator("param", idSchema),
      zValidator("json", archiveSchema),
      async (c) => {
        const [row] = await db
          .update(students)
          .set({ archivedAt: c.req.valid("json").archived ? new Date() : null })
          .where(ownedStudent(c.req.valid("param").id, c.get("organizationId")))
          .returning({ id: students.id, archivedAt: students.archivedAt });
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    // Unlike DELETE, this takes the student's attempts and scores along.
    .post(
      "/:id/erase",
      requireAdmin,
      zValidator("param", idSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        await db.transaction(async (tx) => {
          // Keeps a new attempt from starting between the two deletes.
          const [student] = await tx
            .select({ id: students.id })
            .from(students)
            .where(ownedStudent(id, organizationId))
            .for("update");
          if (!student) throw notFound();
          await tx
            .delete(attempts)
            .where(
              and(
                eq(attempts.studentId, id),
                eq(attempts.organizationId, organizationId),
              ),
            );
          await tx.delete(students).where(ownedStudent(id, organizationId));
        });
        return c.json({ id });
      },
    )
    .delete("/:id", requireAdmin, zValidator("param", idSchema), async (c) => {
      const [row] = await deleteUnused(() =>
        db
          .delete(students)
          .where(ownedStudent(c.req.valid("param").id, c.get("organizationId")))
          .returning({ id: students.id }),
      );
      if (!row) throw notFound();
      return c.json(row);
    });
}

interface QuestionDraw extends NumberRange {
  questionId: string;
  questionText: string;
  setTitle: string | null;
  status: string;
  points: number | null;
  maxPoints: number;
}

/** Takes the newest draw first. Every draw counts as seen; only scored ones have points. */
function summarizeQuestions(rows: QuestionDraw[]) {
  return [...Map.groupBy(rows, (row) => row.questionId).values()].map(
    (seen) => {
      const scored = seen.filter((draw) => draw.status === "scored");
      // The same question can be worth different points in different exams.
      const total = scored.reduce(
        (sum, draw) => sum + percentage(draw.points ?? 0, draw.maxPoints),
        0,
      );
      return {
        questionId: seen[0]!.questionId,
        text: seen[0]!.questionText,
        minNumber: seen[0]!.minNumber,
        maxNumber: seen[0]!.maxNumber,
        setTitle: seen[0]!.setTitle,
        timesSeen: seen.length,
        timesScored: scored.length,
        averagePercent: scored.length > 0 ? total / scored.length : null,
        lastPoints: scored[0]?.points ?? null,
        lastMaxPoints: scored[0]?.maxPoints ?? null,
      };
    },
  );
}
