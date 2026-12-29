import { randomInt } from "node:crypto";

/** Leaves out 0, O, 1, I and L, which are easy to misread. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Makes a 4-character number that isn't in `taken`, and adds it there. Always
 * mixes letters and digits, so it doesn't look like a number from the school.
 */
export function generateStudentNumber(taken: Set<string>) {
  for (;;) {
    const number = Array.from(
      { length: 4 },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join("");
    if (/\d/.test(number) && /\D/.test(number) && !taken.has(number)) {
      taken.add(number);
      return number;
    }
  }
}
