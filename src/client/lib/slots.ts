import { countSlots } from "../../shared/schemas/exam.ts";

type Slot =
  | { maxPoints: number | null }
  /** Linked slots, which one question set fills. */
  | { linkedPoints: (number | null)[] };

export const slotPoints = (slot: Slot) =>
  ("linkedPoints" in slot ? slot.linkedPoints : [slot.maxPoints]).reduce<number>(
    (sum, points) => sum + (points ?? 0),
    0,
  );

/** Each with the number of its first question in the section, from 1. */
export const withNumbers = <T extends Slot>(slots: T[]) =>
  slots.map((slot, index) => ({
    slot,
    first: countSlots(slots.slice(0, index)) + 1,
  }));
