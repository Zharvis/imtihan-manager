import { z } from "zod";
import { NUMBER_LIMITS, NUMBER_PLACEHOLDER } from "../number-question.js";
import { archivedFilter, nameSchema, optionalText } from "./common.js";

/**
 * How a question behaves in an exam. A basic one is asked aloud and scored. A
 * number question is too, with a random number from its range in its text.
 */
export const QUESTION_TYPES = ["basic", "number"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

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

export const rangeEnd = z
  .number()
  .int()
  .min(NUMBER_LIMITS.min)
  .max(NUMBER_LIMITS.max)
  .nullable();

const uncheckedContent = z.object({
  type: z.enum(QUESTION_TYPES).default("basic"),
  text: questionText,
  minNumber: rangeEnd.default(null),
  maxNumber: rangeEnd.default(null),
  modelAnswer,
  criteria: z.array(criterionSchema).max(50).default([]),
});

export type QuestionContentInput = z.input<typeof uncheckedContent>;
export type Content = z.output<typeof uncheckedContent>;

export const hasNumber = ({ type, text }: Pick<Content, "type" | "text">) =>
  type !== "number" || text.includes(NUMBER_PLACEHOLDER);
/** A number question has one, and no other question does. */
export const hasRange = ({
  type,
  minNumber,
  maxNumber,
}: Pick<Content, "type" | "minNumber" | "maxNumber">) =>
  type === "number"
    ? minNumber !== null && maxNumber !== null && minNumber < maxNumber
    : minNumber === null && maxNumber === null;

/** A question's content with more fields, and its number and range checked. */
export const contentWith = <T extends z.ZodRawShape>(fields: T) =>
  uncheckedContent
    .extend(fields)
    // TypeScript can't tell that the added fields leave the content's own alone.
    .refine((content) => hasNumber(content as Content), { path: ["text"] })
    .refine((content) => hasRange(content as Content), { path: ["maxNumber"] });

export const questionSchema = contentWith({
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
