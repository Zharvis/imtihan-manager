import { z } from "zod";
import { archivedFilter, nameSchema } from "./common.js";

// Scores come in half points, so the maximum has to be reachable.
export const SLOT_POINTS = { min: 0.5, max: 1000, step: 0.5 };

const slotSchema = z.object({
  maxPoints: z
    .number()
    .min(SLOT_POINTS.min)
    .max(SLOT_POINTS.max)
    .multipleOf(SLOT_POINTS.step)
    .nullable(),
  questionIds: z
    .array(z.uuid())
    .max(5000)
    .transform((ids) => [...new Set(ids)]),
});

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
        slots: z.array(slotSchema).max(100),
      }),
    )
    .max(50),
});
export type ExamDraft = z.input<typeof examDraftSchema>;

/** Section and slot numbers start at 1. */
export interface SlotPosition {
  section: number;
  slot: number;
}

export type ExamProblem =
  | { code: "no_class" }
  | { code: "no_section" }
  | { code: "empty_section"; section: number }
  | ({ code: "slot_without_points" } & SlotPosition)
  | ({ code: "slot_without_questions" } & SlotPosition)
  /** These slots share fewer questions than there are slots. */
  | { code: "too_few_questions"; slots: SlotPosition[]; available: number };

export interface ExamWarning extends SlotPosition {
  code: "no_reroll_questions";
}
