import { z } from "zod";
import { nameSchema, optionalText } from "./common.js";

export const studentSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  studentNumber: optionalText(50),
  classId: z.uuid(),
});

export const studentFilterSchema = z.object({ classId: z.uuid().optional() });
