import { expect, test } from "vitest";
import { chooseOption, selectNumber } from "../../src/server/question-selection.js";
import type { DrawStatus } from "../../src/shared/schemas/attempt.js";

/** Chooses from what is picked for each slot, in the order given. */
function choose(
  picks: Record<string, string[]>,
  slot: string,
  drawn: [slot: string, option: string, status: DrawStatus][] = [],
  isReroll = false,
) {
  return chooseOption({
    picked: Object.entries(picks).flatMap(([slot, options]) =>
      options.map((option) => ({ slot, option })),
    ),
    draws: drawn.map(([slot, option, status]) => ({ slot, option, status })),
    slot,
    isReroll,
  });
}

test("takes the first question picked for the slot", () => {
  expect(choose({ a: ["q1", "q2"], b: ["q3"] }, "a")).toBe("q1");
  expect(choose({ a: [], b: ["q3"] }, "a")).toBeUndefined();
});

test("never repeats a question, even one that was replaced", () => {
  const picks = { a: ["q1", "q2", "q3"], b: ["q1", "q2", "q3"] };
  expect(
    choose(picks, "b", [
      ["a", "q1", "rerolled"],
      ["a", "q2", "open"],
    ]),
  ).toBe("q3");
});

test("leaves the empty slots the questions they need", () => {
  expect(choose({ a: ["q1", "q2"], b: ["q1"] }, "a")).toBe("q2");
  // Slot b has its question already, so it needs none.
  expect(choose({ a: ["q1", "q2"], b: ["q1", "q3"] }, "a", [["b", "q3", "open"]])).toBe("q1");
  // A slot whose draw was replaced elsewhere counts as empty.
  expect(
    choose({ a: ["q1", "q2"], b: ["q1", "q3"] }, "a", [["b", "q3", "rerolled"]]),
  ).toBe("q2");
});

test("a question archived mid-attempt leaves one of two slots without", () => {
  // Both slots are left with q1 alone.
  const picks = { a: ["q1"], b: ["q1"] };
  expect(choose(picks, "a")).toBe("q1");
  // A reroll that finds nothing keeps its question, so it doesn't take the other slot's.
  expect(choose(picks, "a", [["a", "q2", "rerolled"]], true)).toBeUndefined();
});

test("a number comes from what is left of the range", () => {
  const range = { minNumber: 3, maxNumber: 6 };
  expect(selectNumber(range, [3, 6, 4, 4, 99])).toBe(5);
  expect(selectNumber(range, [4, 5, 6])).toBe(3);
  expect(selectNumber(range, [3, 4, 5, 6])).toBeUndefined();
  expect(selectNumber({ minNumber: null, maxNumber: null })).toBeNull();
  const numbers = Array.from({ length: 200 }, () => selectNumber(range, [4]));
  expect([...new Set(numbers)].toSorted()).toEqual([3, 5, 6]);
});
