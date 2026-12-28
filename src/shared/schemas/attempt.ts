import { z } from "zod";

export const ATTEMPT_STATUSES = [
  "in_progress",
  "finished",
  "cancelled",
] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

/** A draw is open until its attempt finishes, which makes its points final. */
export const DRAW_STATUSES = [
  "open",
  "scored",
  "rerolled",
  "cancelled",
] as const;
export type DrawStatus = (typeof DRAW_STATUSES)[number];

export const startAttemptSchema = z.object({
  examId: z.uuid(),
  studentId: z.uuid(),
});

export const attemptFilterSchema = z.object({
  status: z.enum(ATTEMPT_STATUSES).optional(),
  mine: z.literal("true").optional(),
});

export const slotParamSchema = z.object({ id: z.uuid(), slotId: z.uuid() });
export const drawParamSchema = z.object({ id: z.uuid(), drawId: z.uuid() });

/** Only what changed. Null clears a mark or the points. */
export const scoreSchema = z
  .object({
    marks: z.record(z.uuid(), z.number().nullable()).optional(),
    points: z.number().nullable().optional(),
    note: z.string().max(5000).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Provide at least one field to update",
  });
export type ScoreInput = z.infer<typeof scoreSchema>;
