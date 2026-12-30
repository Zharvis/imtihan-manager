/** Where a number question's text and model answer show its number. */
export const NUMBER_PLACEHOLDER = "{sayı}";

export const NUMBER_LIMITS = { min: 0, max: 1_000_000 };

/** Both included. Null unless it's a number question. */
export interface NumberRange {
  minNumber: number | null;
  maxNumber: number | null;
}

/** Puts in the number drawn or, before there is one, the range it comes from. */
export function fillNumber(
  text: string,
  { minNumber, maxNumber, number }: NumberRange & { number?: number | null },
) {
  // In a basic question the placeholder is ordinary text.
  if (minNumber === null || maxNumber === null) return text;
  return text.replaceAll(
    NUMBER_PLACEHOLDER,
    String(number ?? `${minNumber}–${maxNumber}`),
  );
}
