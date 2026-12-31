/**
 * Linked slots are written together, with the points of each. A fixed slot has
 * a heading and a number slot a text, which are null for other slots loaded one
 * by one.
 */
type Linked<T> = T extends { linkedPoints: unknown[] } ? T : never;
type Fixed<T> = T extends { heading: string | null }
  ? T & { heading: string }
  : never;
type NumberSlot<T> = T extends { numberText: string | null }
  ? T & { numberText: string }
  : never;

export const isLinked = <T extends object>(slot: T): slot is Linked<T> =>
  "linkedPoints" in slot;

export const isFixed = <T extends object>(slot: T): slot is Fixed<T> =>
  "heading" in slot && slot.heading !== null;

/** Not for a slot that draws a number question from the bank. */
export const isNumberSlot = <T extends object>(
  slot: T,
): slot is NumberSlot<T> => "numberText" in slot && slot.numberText !== null;

/** Asks its own text and takes nothing from the bank, so it can't be rerolled. */
export const isWrittenInExam = <T extends object>(
  slot: T,
): slot is Fixed<T> | NumberSlot<T> => isFixed(slot) || isNumberSlot(slot);
