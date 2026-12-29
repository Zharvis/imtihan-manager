import { eq } from "drizzle-orm";
import type { z } from "zod";
import { nameKey } from "../shared/names.js";
import type { bulkStudentsSchema, studentSchema } from "../shared/schemas/student.js";
import type { Database } from "./db/index.js";
import { classes, organization, students } from "./db/schema.js";
import { ApiError } from "./errors.js";
import { generateStudentNumber } from "./student-number.js";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const lockOrganization = (tx: Transaction, organizationId: string) =>
  tx
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .for("no key update");

/** Adds one student, with a generated number if they have none. */
export function addStudent(
  db: Database,
  organizationId: string,
  values: z.output<typeof studentSchema>,
) {
  return db.transaction(async (tx) => {
    // One at a time, or a generated number could be taken by another student.
    await lockOrganization(tx, organizationId);
    let { studentNumber } = values;
    if (!studentNumber) {
      const existing = await tx
        .select({ studentNumber: students.studentNumber })
        .from(students)
        .where(eq(students.organizationId, organizationId));
      studentNumber = generateStudentNumber(takenNumbers(existing));
    }
    const [row] = await tx
      .insert(students)
      .values({ ...values, studentNumber, organizationId })
      .returning();
    return row!;
  });
}

const takenNumbers = (rows: { studentNumber: string | null }[]) =>
  new Set(
    rows.flatMap(({ studentNumber }) => studentNumber?.toUpperCase() ?? []),
  );

/**
 * Adds a list of students, and the classes it names that don't exist yet.
 * Skips students who are already there, so a list can be added again.
 * Students without a number get a generated one.
 */
export function addStudents(
  db: Database,
  organizationId: string,
  input: z.output<typeof bulkStudentsSchema>,
) {
  return db.transaction(async (tx) => {
    // One list at a time, or two could create the same class or students.
    await lockOrganization(tx, organizationId);

    const classRows = await tx
      .select({ id: classes.id, name: classes.name })
      .from(classes)
      .where(eq(classes.organizationId, organizationId))
      .orderBy(classes.createdAt, classes.id);
    if (input.classId && !classRows.some(({ id }) => id === input.classId)) {
      throw new ApiError(400, "invalid_reference");
    }
    const classIds = new Map<string, string>();
    for (const { id, name } of classRows) {
      if (!classIds.has(nameKey(name))) classIds.set(nameKey(name), id);
    }

    const existing = await tx
      .select({
        firstName: students.firstName,
        lastName: students.lastName,
        studentNumber: students.studentNumber,
        classId: students.classId,
      })
      .from(students)
      .where(eq(students.organizationId, organizationId));
    const seen = new Set(
      existing.flatMap((row) => studentKeys(row, row.classId)),
    );

    const added: typeof input.students = [];
    const skipped: string[] = [];
    const newClasses = new Map<string, string>();
    for (const row of input.students) {
      const key = row.className && nameKey(row.className);
      const classId = key ? classIds.get(key) : input.classId;
      const keys = studentKeys(row, classId ?? `new ${key}`);
      // With a number, the first key: the same student may have changed class.
      if (seen.has(keys[0]!)) {
        skipped.push(`${row.firstName} ${row.lastName}`);
        continue;
      }
      for (const studentKey of keys) seen.add(studentKey);
      added.push(row);
      if (key && !classId && !newClasses.has(key)) {
        newClasses.set(key, row.className!);
      }
    }

    if (newClasses.size > 0) {
      const created = await tx
        .insert(classes)
        .values([...newClasses.values()].map((name) => ({ name, organizationId })))
        .returning({ id: classes.id, name: classes.name });
      for (const { id, name } of created) classIds.set(nameKey(name), id);
    }
    if (added.length > 0) {
      const taken = takenNumbers([...existing, ...added]);
      await tx.insert(students).values(
        added.map(({ className, ...row }) => ({
          ...row,
          studentNumber: row.studentNumber ?? generateStudentNumber(taken),
          organizationId,
          classId: className
            ? classIds.get(nameKey(className))!
            : input.classId!,
        })),
      );
    }
    return {
      added: added.length,
      skipped,
      createdClasses: [...newClasses.values()],
    };
  });
}

/** What identifies a student: number and name, or class and name without one. */
function studentKeys(
  student: { firstName: string; lastName: string; studentNumber: string | null },
  classId: string,
) {
  const name = nameKey(`${student.firstName} ${student.lastName}`);
  const inClass = JSON.stringify(["class", classId, name]);
  return student.studentNumber
    ? [JSON.stringify(["number", student.studentNumber, name]), inClass]
    : [inClass];
}
