import { z } from "zod";
import { fillNumber, type NumberRange } from "../number-question.js";
import { optionalText } from "./common.js";
import {
  hasCourse,
  hasField,
  hasNumber,
  hasRange,
  MAX_BULK_QUESTIONS,
  modelAnswer,
  placeNames,
  questionContent,
  questionText,
} from "./question.js";

export const SET_LENGTH = { min: 2, max: 20 };

export const questionSetSchema = z.object({
  /** Null for uncategorized. */
  placeId: z.uuid().nullable().default(null),
  title: optionalText(200),
  questions: z
    .array(
      // The ID tells an edited question from a new one.
      questionContent
        .extend({ id: z.uuid().optional() })
        .refine(hasNumber, { path: ["text"] })
        .refine(hasRange, { path: ["maxNumber"] }),
    )
    .min(SET_LENGTH.min)
    .max(SET_LENGTH.max),
});
export type QuestionSetInput = z.input<typeof questionSetSchema>;

export const bulkSetSchema = z
  .object({
    ...placeNames,
    questions: z
      .array(z.object({ text: questionText, modelAnswer }))
      .min(SET_LENGTH.min)
      .max(SET_LENGTH.max),
  })
  .refine(hasField, { path: ["field"] })
  .refine(hasCourse, { path: ["course"] });

export const bulkQuestionSetsSchema = z
  .object({ sets: z.array(bulkSetSchema).min(1) })
  .refine(
    ({ sets }) =>
      sets.reduce((sum, { questions }) => sum + questions.length, 0) <=
      MAX_BULK_QUESTIONS,
    { path: ["sets"] },
  );
export type BulkQuestionSetsInput = z.input<typeof bulkQuestionSetsSchema>;

/** What a set is called: its title, or else its first question. */
export const setName = ({
  title,
  questions,
}: {
  title: string | null;
  questions: ({ text: string } & NumberRange)[];
}) => title ?? fillNumber(questions[0]!.text, questions[0]!);
