import { z } from "zod";
import { archivedFilter, nameSchema, optionalText } from "./common.js";

const studentFields = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  studentNumber: optionalText(50),
});

export const studentSchema = studentFields.extend({ classId: z.uuid() });

export const studentFilterSchema = z.object({
  classId: z.uuid().optional(),
  archived: archivedFilter,
});

export const MAX_BULK_STUDENTS = 1000;

export const bulkStudentRowSchema = studentFields.extend({
  className: optionalText(200),
});

export const bulkStudentsSchema = z
  .object({
    students: z.array(bulkStudentRowSchema).min(1).max(MAX_BULK_STUDENTS),
    /** For the students without a class name of their own. */
    classId: z.uuid().optional(),
  })
  .refine(
    ({ students, classId }) =>
      classId !== undefined || students.every(({ className }) => className),
    { path: ["classId"] },
  );

export type BulkStudentsInput = z.input<typeof bulkStudentsSchema>;
