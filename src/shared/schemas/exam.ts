import { z } from "zod";
import { isLinked } from "../slot-kinds.js";
import { archivedFilter, nameSchema } from "./common.js";
import { SET_LENGTH } from "./question-set.js";

// Scores come in half points, so the maximum has to be reachable.
export const SLOT_POINTS = { min: 0.5, max: 1000, step: 0.5 };
export const SLOT_MINIMUM = { ...SLOT_POINTS, min: 0 };

const points = ({ min, max, step }: typeof SLOT_POINTS) =>
  z.number().min(min).max(max).multipleOf(step);

/** A draft can hold a minimum that isn't below its maximum, but can't be created. */
const slotPointsSchema = z.object({
  minPoints: points(SLOT_MINIMUM),
  maxPoints: points(SLOT_POINTS).nullable(),
});
export const HEADING_LENGTH = 200;

const pickedIds = z
  .array(z.uuid())
  .max(5000)
  .transform((ids) => [...new Set(ids)]);

const slotSchema = slotPointsSchema.extend({ questionIds: pickedIds });

/** Slots in a row that one question set fills, with the points of each. */
const linkedSlotsSchema = z.object({
  linkedPoints: z
    .array(slotPointsSchema)
    .min(SET_LENGTH.min)
    .max(SET_LENGTH.max),
  setIds: pickedIds,
});

export const MAX_SLOTS = 100;

/** Asks every student the same. The heading can be blank until the exam is created. */
const fixedSlotSchema = slotPointsSchema.extend({
  heading: z.string().trim().max(HEADING_LENGTH),
});

/** Linked slots count as many times as there are. */
export const countSlots = (slots: ({ linkedPoints: unknown[] } | object)[]) =>
  slots.reduce(
    (sum, slot) => sum + (isLinked(slot) ? slot.linkedPoints.length : 1),
    0,
  );

export const EXAM_STATUSES = ["draft", "created"] as const;

export const newExamSchema = z.object({ title: nameSchema });

/** The attempts an admin was asked about, so that no newer one goes too. */
export const deleteAttemptsSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(10_000),
});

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
        slots: z
          .array(z.union([slotSchema, linkedSlotsSchema, fixedSlotSchema]))
          .refine((slots) => countSlots(slots) <= MAX_SLOTS),
      }),
    )
    .max(50),
});
export type ExamDraft = z.input<typeof examDraftSchema>;
/** What a draft consists of, once validated. */
export type ExamStructure = Omit<z.output<typeof examDraftSchema>, "title">;

/** Section and slot numbers start at 1. */
export interface SlotPosition {
  section: number;
  slot: number;
}

/** Linked slots, by the first of them. */
export interface LinkPosition extends SlotPosition {
  length: number;
}

export type ExamProblem =
  | { code: "no_class" }
  | { code: "no_section" }
  | { code: "empty_section"; section: number }
  | ({ code: "slot_without_points" } & SlotPosition)
  | ({ code: "minimum_not_below_maximum" } & SlotPosition)
  | ({ code: "slot_without_heading" } & SlotPosition)
  | ({ code: "slot_without_questions" } & SlotPosition)
  /** These slots share fewer questions than there are slots. */
  | { code: "too_few_questions"; slots: SlotPosition[]; available: number }
  | ({ code: "links_without_sets" } & LinkPosition)
  /** Picked sets with more or fewer questions than there are slots. */
  | ({ code: "sets_dont_fit"; sets: string[] } & LinkPosition)
  | { code: "too_few_sets"; links: LinkPosition[]; available: number };

export type ExamWarning =
  | ({ code: "no_reroll_questions" } & SlotPosition)
  | ({ code: "no_reroll_sets" } & LinkPosition);
