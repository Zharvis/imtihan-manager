import { countSlots } from "../../shared/schemas/exam.ts";
import { isLinked } from "../../shared/slot-kinds.ts";

/** Null while its field is empty. An empty minimum is saved as 0. */
export interface SlotPoints {
  minPoints: number | null;
  maxPoints: number | null;
}

export const NEW_SLOT_POINTS: SlotPoints = { minPoints: 0, maxPoints: null };

type Slot =
  | SlotPoints
  /** Linked slots, which one question set fills. */
  | { linkedPoints: SlotPoints[] };

/** The most points these slots can earn. */
export const slotMaximum = (slot: Slot) =>
  (isLinked(slot) ? slot.linkedPoints : [slot]).reduce(
    (sum, { maxPoints }) => sum + (maxPoints ?? 0),
    0,
  );

/** Each with the number of its first question in the section, from 1. */
export const withNumbers = <T extends Slot>(slots: T[]) =>
  slots.map((slot, index) => ({
    slot,
    first: countSlots(slots.slice(0, index)) + 1,
  }));
