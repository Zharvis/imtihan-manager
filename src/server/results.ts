import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "./db/index.js";
import {
  attemptReopenings,
  attempts,
  attemptTakeovers,
  classes,
  draws,
  examSections,
  examSlots,
  exams,
  students,
  user,
} from "./db/schema.js";
import { loadSections } from "./exam-structure.js";

/** Newest first. `where` must filter by organization. */
export function listAttempts(db: Database, where: SQL | undefined) {
  const points = db
    .select({
      attemptId: draws.attemptId,
      total: sql<number>`sum(${draws.points})`.as("points_total"),
    })
    .from(draws)
    .where(eq(draws.status, "scored"))
    .groupBy(draws.attemptId)
    .as("attempt_points");
  const maximums = db
    .select({
      examId: examSections.examId,
      total: sql<number>`sum(${examSlots.maxPoints})`.as("max_total"),
    })
    .from(examSlots)
    .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
    .groupBy(examSections.examId)
    .as("exam_maximums");
  return db
    .select({
      id: attempts.id,
      status: attempts.status,
      startedAt: attempts.startedAt,
      finishedAt: attempts.finishedAt,
      examId: attempts.examId,
      examTitle: exams.title,
      studentId: students.id,
      studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
      studentNumber: students.studentNumber,
      className: classes.name,
      examinerId: attempts.examinerId,
      examinerName: user.name,
      // Null unless the attempt is finished.
      points: points.total,
      maxPoints: maximums.total,
    })
    .from(attempts)
    .innerJoin(exams, eq(exams.id, attempts.examId))
    .innerJoin(students, eq(students.id, attempts.studentId))
    .innerJoin(classes, eq(classes.id, students.classId))
    .innerJoin(user, eq(user.id, attempts.examinerId))
    .innerJoin(maximums, eq(maximums.examId, attempts.examId))
    .leftJoin(points, eq(points.attemptId, attempts.id))
    .where(where)
    .orderBy(desc(attempts.startedAt), desc(attempts.id));
}

/** One attempt with its sections, slots and every draw. */
export async function loadAttempt(
  db: Database,
  organizationId: string,
  where: SQL | undefined,
) {
  const [attempt] = await db
    .select({
      id: attempts.id,
      status: attempts.status,
      startedAt: attempts.startedAt,
      finishedAt: attempts.finishedAt,
      cancelledAt: attempts.cancelledAt,
      examId: attempts.examId,
      examTitle: exams.title,
      studentId: students.id,
      studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
      className: classes.name,
      examinerId: attempts.examinerId,
      examinerName: user.name,
    })
    .from(attempts)
    .innerJoin(exams, eq(exams.id, attempts.examId))
    .innerJoin(students, eq(students.id, attempts.studentId))
    .innerJoin(classes, eq(classes.id, students.classId))
    .innerJoin(user, eq(user.id, attempts.examinerId))
    .where(and(eq(attempts.organizationId, organizationId), where));
  if (!attempt) return undefined;

  const previousExaminer = alias(user, "previous_examiner");
  const [sections, attemptDraws, reopenings, takeovers] = await Promise.all([
    loadSections(db, organizationId, attempt.examId),
    db
      .select({
        id: draws.id,
        revision: draws.revision,
        slotId: draws.slotId,
        status: draws.status,
        questionText: draws.questionText,
        minNumber: draws.minNumber,
        maxNumber: draws.maxNumber,
        number: draws.number,
        replacedNumbers: draws.replacedNumbers,
        setTitle: draws.setTitle,
        modelAnswer: draws.modelAnswer,
        criteria: draws.criteria,
        minPoints: draws.minPoints,
        maxPoints: draws.maxPoints,
        marks: draws.marks,
        points: draws.points,
        note: draws.note,
        drawnAt: draws.drawnAt,
      })
      .from(draws)
      .where(
        and(
          eq(draws.attemptId, attempt.id),
          eq(draws.organizationId, organizationId),
        ),
      )
      .orderBy(asc(draws.drawnAt), asc(draws.id)),
    db
      .select({
        id: attemptReopenings.id,
        createdAt: attemptReopenings.createdAt,
        userName: user.name,
      })
      .from(attemptReopenings)
      .innerJoin(user, eq(user.id, attemptReopenings.userId))
      .where(
        and(
          eq(attemptReopenings.attemptId, attempt.id),
          eq(attemptReopenings.organizationId, organizationId),
        ),
      )
      .orderBy(asc(attemptReopenings.createdAt)),
    db
      .select({
        id: attemptTakeovers.id,
        createdAt: attemptTakeovers.createdAt,
        userName: user.name,
        previousExaminerName: previousExaminer.name,
      })
      .from(attemptTakeovers)
      .innerJoin(user, eq(user.id, attemptTakeovers.userId))
      .innerJoin(
        previousExaminer,
        eq(previousExaminer.id, attemptTakeovers.previousExaminerId),
      )
      .where(
        and(
          eq(attemptTakeovers.attemptId, attempt.id),
          eq(attemptTakeovers.organizationId, organizationId),
        ),
      )
      .orderBy(asc(attemptTakeovers.createdAt)),
  ]);

  const isCurrent = (status: string) => status === "open" || status === "scored";
  const sectionResults = sections.map((section) => {
    const slots = section.slots.map((slot) => {
      const slotDraws = attemptDraws.filter((draw) => draw.slotId === slot.id);
      return {
        id: slot.id,
        linkId: slot.linkId,
        heading: slot.heading,
        numberText: slot.numberText,
        minPoints: slot.minPoints,
        maxPoints: slot.maxPoints ?? 0,
        draw: slotDraws.find((draw) => isCurrent(draw.status)) ?? null,
        discardedDraws: slotDraws.filter((draw) => !isCurrent(draw.status)),
      };
    });
    return {
      id: section.id,
      title: section.title,
      slots,
      points: slots.reduce((sum, { draw }) => sum + (draw?.points ?? 0), 0),
      maxPoints: slots.reduce((sum, slot) => sum + slot.maxPoints, 0),
    };
  });
  return {
    ...attempt,
    reopenings,
    takeovers,
    sections: sectionResults,
    points: sectionResults.reduce((sum, section) => sum + section.points, 0),
    maxPoints: sectionResults.reduce(
      (sum, section) => sum + section.maxPoints,
      0,
    ),
  };
}
