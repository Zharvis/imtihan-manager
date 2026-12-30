/**
 * Linked slots are written together, with the points of each. A fixed slot has
 * a heading, which is null for other slots loaded one by one.
 */
type Linked<T> = T extends { linkedPoints: unknown[] } ? T : never;
type Fixed<T> = T extends { heading: string | null }
  ? T & { heading: string }
  : never;

export const isLinked = <T extends object>(slot: T): slot is Linked<T> =>
  "linkedPoints" in slot;

export const isFixed = <T extends object>(slot: T): slot is Fixed<T> =>
  "heading" in slot && slot.heading !== null;
