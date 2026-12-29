import { expect, test } from "vitest";
import { canFillSlots, matchSlots } from "../../src/server/slot-matching.js";

test("fills slots whose questions overlap", () => {
  expect(canFillSlots([])).toBe(true);
  expect(canFillSlots([["a", "b"], ["a"]])).toBe(true);
  expect(canFillSlots([["a", "b"], ["b", "c"], ["a"], ["c", "d"]])).toBe(true);
  expect(canFillSlots([["a", "a"], ["a"]])).toBe(false);
  expect(canFillSlots([[]])).toBe(false);
});

test("names the slots that compete for too few questions", () => {
  expect(matchSlots([["a", "b"], ["x", "y", "z"], ["b", "a"], ["a"]])).toEqual({
    filled: 3,
    shortages: [{ slots: [0, 2, 3], available: 2 }],
  });
  expect(matchSlots([["a"], ["b"], ["a"], ["b"], ["a"]])).toEqual({
    filled: 2,
    shortages: [
      { slots: [0, 2, 4], available: 1 },
      { slots: [1, 3], available: 1 },
    ],
  });
});

/** Tries every assignment. */
function bruteForce(options: string[][], used = new Set<string>()): number {
  const [first, ...rest] = options;
  if (!first) return 0;
  let best = bruteForce(rest, used);
  for (const id of first) {
    if (used.has(id)) continue;
    best = Math.max(best, 1 + bruteForce(rest, new Set([...used, id])));
  }
  return best;
}

test("agrees with trying every assignment", () => {
  for (let seed = 0; seed < 400; seed++) {
    const options = Array.from({ length: 1 + (seed % 5) }, (_, slot) =>
      ["a", "b", "c", "d", "e"].filter(
        (_, id) => ((seed * 7919 + slot * 104729) >> (id + slot)) % 3 === 0,
      ),
    );
    expect(matchSlots(options).filled, JSON.stringify(options)).toBe(
      bruteForce(options),
    );
  }
});
