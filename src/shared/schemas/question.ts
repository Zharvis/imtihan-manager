import { z } from "zod";
import { archivedFilter, nameSchema, optionalText } from "./common.js";

/** How a question behaves in an exam. A basic one is asked aloud and scored. */
export const QUESTION_TYPES = ["basic"] as const;

const base = {
  label: nameSchema,
  weight: z.number().min(0.5).max(100).multipleOf(0.5).default(1),
};

const criterionSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("yes_no") }),
  z.object({
    ...base,
    kind: z.literal("count"),
    maxCount: z.number().int().min(1).max(100),
  }),
  z.object({ ...base, kind: z.literal("scale") }),
]);

const questionText = z.string().trim().min(1).max(5000);
const modelAnswer = optionalText(10_000);

export const questionSchema = z.object({
  /** Null for uncategorized. */
  placeId: z.uuid().nullable().default(null),
  text: questionText,
  modelAnswer,
  criteria: z.array(criterionSchema).max(50).default([]),
});
export type QuestionInput = z.input<typeof questionSchema>;

export const MAX_BULK_QUESTIONS = 1000;

/** The places are names. A row without any is uncategorized. */
export const bulkQuestionRowSchema = z
  .object({
    text: questionText,
    modelAnswer,
    field: optionalText(200),
    course: optionalText(200),
    topic: optionalText(200),
  })
  .refine(({ field, course }) => field || !course, { path: ["field"] })
  .refine(({ course, topic }) => course || !topic, { path: ["course"] });

export const bulkQuestionsSchema = z.object({
  questions: z.array(bulkQuestionRowSchema).min(1).max(MAX_BULK_QUESTIONS),
});
export type BulkQuestionsInput = z.input<typeof bulkQuestionsSchema>;

export const questionFilterSchema = z.object({
  archived: archivedFilter,
});

export const moveQuestionsSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(10_000)
    .transform((ids) => [...new Set(ids)]),
  placeId: z.uuid().nullable(),
});
