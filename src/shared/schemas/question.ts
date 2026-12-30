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

export const questionText = z.string().trim().min(1).max(5000);
export const modelAnswer = optionalText(10_000);

export const questionContentSchema = z.object({
  text: questionText,
  modelAnswer,
  criteria: z.array(criterionSchema).max(50).default([]),
});

export const questionSchema = questionContentSchema.extend({
  /** Null for uncategorized. */
  placeId: z.uuid().nullable().default(null),
});
export type QuestionInput = z.input<typeof questionSchema>;

export const MAX_BULK_QUESTIONS = 1000;

/** Names from the field down. Without any, it's uncategorized. */
export const placeNames = {
  field: optionalText(200),
  course: optionalText(200),
  topic: optionalText(200),
};
interface PlaceNames {
  field: string | null;
  course: string | null;
  topic: string | null;
}
export const hasField = ({ field, course }: PlaceNames) =>
  Boolean(field || !course);
export const hasCourse = ({ course, topic }: PlaceNames) =>
  Boolean(course || !topic);

export const bulkQuestionRowSchema = z
  .object({ text: questionText, modelAnswer, ...placeNames })
  .refine(hasField, { path: ["field"] })
  .refine(hasCourse, { path: ["course"] });

export const bulkQuestionsSchema = z.object({
  questions: z.array(bulkQuestionRowSchema).min(1).max(MAX_BULK_QUESTIONS),
});
export type BulkQuestionsInput = z.input<typeof bulkQuestionsSchema>;

export const questionFilterSchema = z.object({
  archived: archivedFilter,
});

const movedIds = z
  .array(z.uuid())
  .max(10_000)
  .default([])
  .transform((ids) => [...new Set(ids)]);

/** Questions and question sets, moved together. */
export const moveQuestionsSchema = z
  .object({
    ids: movedIds,
    setIds: movedIds,
    placeId: z.uuid().nullable(),
  })
  .refine(({ ids, setIds }) => ids.length + setIds.length > 0);
