import { expect, test } from "vitest";
import {
  calculatePoints,
  criterionPoints,
  isValidManualPoints,
  isValidMark,
  roundToHalf,
  type Criterion,
} from "../../src/shared/scoring.js";

const criterion = (
  id: string,
  kind: Criterion["kind"],
  weight = 1,
  maxCount: number | null = null,
): Criterion => ({ id, label: id, kind, weight, maxCount });

test("the example in the spec: right number plus 4 of 8 planets is 2.5 of 4", () => {
  const criteria = [
    criterion("number", "yes_no", 1),
    criterion("planets", "count", 3, 8),
  ];
  expect(calculatePoints(criteria, { number: 1, planets: 4 }, 4)).toBe(2.5);
  expect(criterionPoints(1, [1, 3], 4)).toBe(1);
  expect(criterionPoints(3, [1, 3], 4)).toBe(3);
});

test("full marks always add up to the maximum", () => {
  for (const size of [1, 3, 7, 11]) {
    const criteria = Array.from({ length: size }, (_, index) =>
      criterion(`c${index}`, "scale", index + 0.5),
    );
    const marks = Object.fromEntries(criteria.map(({ id }) => [id, 100]));
    expect(calculatePoints(criteria, marks, 7.5)).toBe(7.5);
  }
});

test("only the final score is rounded", () => {
  // Three thirds of 1 point: rounding each one first would give 1.5.
  const thirds = ["a", "b", "c"].map((id) => criterion(id, "yes_no"));
  expect(calculatePoints(thirds, { a: 1, b: 1, c: 1 }, 1)).toBe(1);
  expect(calculatePoints(thirds, { a: 1, b: 0, c: 0 }, 1)).toBe(0.5);
});

test("rounds to half points, with quarters going up", () => {
  expect([0.24, 0.25, 0.74, 0.75, 2.2499999999999996].map(roundToHalf)).toEqual(
    [0, 0.5, 0.5, 1, 2.5],
  );
});

test("has no points until every criterion is marked, 0 included", () => {
  const criteria = [criterion("a", "yes_no"), criterion("b", "scale")];
  expect(calculatePoints(criteria, { a: 1 }, 4)).toBeNull();
  expect(calculatePoints(criteria, { a: 0, b: 0 }, 4)).toBe(0);
  expect(calculatePoints([], {}, 4)).toBeNull();
});

test("checks marks against their kind", () => {
  expect(isValidMark(criterion("a", "yes_no"), 0.5)).toBe(false);
  expect(isValidMark(criterion("a", "count", 1, 8), 8)).toBe(true);
  expect(isValidMark(criterion("a", "count", 1, 8), 9)).toBe(false);
  expect(isValidMark(criterion("a", "count", 1, 8), 1.5)).toBe(false);
  expect(isValidMark(criterion("a", "scale"), 75)).toBe(true);
  expect(isValidMark(criterion("a", "scale"), 60)).toBe(false);
});

test("manual points go from 0 to the maximum in half steps", () => {
  expect(isValidManualPoints(0, 4)).toBe(true);
  expect(isValidManualPoints(3.5, 4)).toBe(true);
  expect(isValidManualPoints(3.25, 4)).toBe(false);
  expect(isValidManualPoints(4.5, 4)).toBe(false);
  expect(isValidManualPoints(-0.5, 4)).toBe(false);
});
