import { z } from "zod";
import { nameSchema, optionalText } from "./common.js";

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

export const questionSchema = z.object({
  categoryId: z.uuid(),
  text: z.string().trim().min(1).max(5000),
  modelAnswer: optionalText(10_000),
  criteria: z.array(criterionSchema).max(50).default([]),
});
export type QuestionInput = z.input<typeof questionSchema>;

export const archiveSchema = z.object({ archived: z.boolean() });

export const questionFilterSchema = z.object({
  categoryId: z.uuid().optional(),
  archived: z.enum(["true", "false"]).default("false"),
});
