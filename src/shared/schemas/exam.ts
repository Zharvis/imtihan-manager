import { z } from "zod";
import { archivedFilter, nameSchema } from "./common.js";

export const EXAM_STATUSES = ["draft", "created"] as const;

export const newExamSchema = z.object({ title: nameSchema });

export const examFilterSchema = z.object({ archived: archivedFilter });

/** The whole draft. Saving replaces its classes, sections and slots. */
export const examDraftSchema = z.object({
  title: nameSchema,
  classIds: z
    .array(z.uuid())
    .max(200)
    .transform((ids) => [...new Set(ids)]),
  sections: z
    .array(
      z.object({
        title: nameSchema,
        slots: z.array(z.object({ categoryId: z.uuid().nullable() })).max(100),
      }),
    )
    .max(50),
});
export type ExamDraft = z.input<typeof examDraftSchema>;

/** Section and slot numbers start at 1. */
export type ExamProblem =
  | { code: "no_class" }
  | { code: "no_section" }
  | { code: "empty_section"; section: number }
  | { code: "slot_without_category"; section: number; slot: number }
  | {
      code: "too_few_questions";
      category: string;
      needed: number;
      available: number;
    };

export interface ExamWarning {
  code: "no_reroll_questions";
  category: string;
}
