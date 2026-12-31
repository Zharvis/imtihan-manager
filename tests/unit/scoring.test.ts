import { expect, test } from "vitest";
import {
  applyScore,
  calculatePoints,
  criterionPoints,
  isValidManualPoints,
  isValidMark,
  roundToHalf,
  slotMinimum,
  type Criterion,
} from "../../src/shared/scoring.js";

const criterion = (
  id: string,
  kind: Criterion["kind"],
  weight = 1,
  maxCount: number | null = null,
): Criterion => ({ id, label: id, kind, weight, maxCount });

const range = (minPoints: number, maxPoints: number) => ({
  minPoints,
  maxPoints,
});
const upTo = (maxPoints: number) => range(0, maxPoints);

test("the example in the spec: right number plus 4 of 8 planets is 2.5 of 4", () => {
  const criteria = [
    criterion("number", "yes_no", 1),
    criterion("planets", "count", 3, 8),
  ];
  expect(calculatePoints(criteria, { number: 1, planets: 4 }, upTo(4))).toBe(2.5);
  expect(criterionPoints(1, [1, 3], 4)).toBe(1);
  expect(criterionPoints(3, [1, 3], 4)).toBe(3);
});

test("full marks always add up to the maximum", () => {
  for (const size of [1, 3, 7, 11]) {
    const criteria = Array.from({ length: size }, (_, index) =>
      criterion(`c${index}`, "scale", index + 0.5),
    );
    const marks = Object.fromEntries(criteria.map(({ id }) => [id, 100]));
    expect(calculatePoints(criteria, marks, upTo(7.5))).toBe(7.5);
  }
});

test("only the final score is rounded", () => {
  // Three thirds of 1 point: rounding each one first would give 1.5.
  const thirds = ["a", "b", "c"].map((id) => criterion(id, "yes_no"));
  expect(calculatePoints(thirds, { a: 1, b: 1, c: 1 }, upTo(1))).toBe(1);
  expect(calculatePoints(thirds, { a: 1, b: 0, c: 0 }, upTo(1))).toBe(0.5);
});

test("rounds to half points, with quarters going up", () => {
  expect([0.24, 0.25, 0.74, 0.75, 2.2499999999999996].map(roundToHalf)).toEqual(
    [0, 0.5, 0.5, 1, 2.5],
  );
});

test("has no points until every criterion is marked, 0 included", () => {
  const criteria = [criterion("a", "yes_no"), criterion("b", "scale")];
  expect(calculatePoints(criteria, { a: 1 }, upTo(4))).toBeNull();
  expect(calculatePoints(criteria, { a: 0, b: 0 }, upTo(4))).toBe(0);
  expect(calculatePoints([], {}, upTo(4))).toBeNull();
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
  expect(isValidManualPoints(0, upTo(4))).toBe(true);
  expect(isValidManualPoints(3.5, upTo(4))).toBe(true);
  expect(isValidManualPoints(3.25, upTo(4))).toBe(false);
  expect(isValidManualPoints(4.5, upTo(4))).toBe(false);
  expect(isValidManualPoints(-0.5, upTo(4))).toBe(false);
});

test("spreads points over the range between the minimum and maximum", () => {
  const criteria = [criterion("a", "scale")];
  const points = [0, 25, 50, 75, 100].map((mark) =>
    calculatePoints(criteria, { a: mark }, range(5, 10)),
  );
  // A quarter is 6.25 and three quarters 8.75, which round up.
  expect(points).toEqual([5, 6.5, 7.5, 9, 10]);
  expect(calculatePoints(criteria, {}, range(5, 10))).toBeNull();
});

test("weights share only what's above the minimum, and round at the end", () => {
  const criteria = [
    criterion("number", "yes_no", 1),
    criterion("planets", "count", 3, 8),
  ];
  const score = (number: number, planets: number) =>
    calculatePoints(criteria, { number, planets }, range(2, 6));
  expect(score(0, 0)).toBe(2);
  expect(score(1, 4)).toBe(4.5);
  expect(score(1, 8)).toBe(6);
  const thirds = ["a", "b", "c"].map((id) => criterion(id, "yes_no"));
  // 1.5 plus a third is 1.8333.
  expect(
    calculatePoints(thirds, { a: 1, b: 0, c: 0 }, range(1.5, 2.5)),
  ).toBe(2);
});

test("manual points start at the minimum", () => {
  expect(isValidManualPoints(4.5, range(5, 10))).toBe(false);
  expect(isValidManualPoints(0, range(5, 10))).toBe(false);
  expect(isValidManualPoints(5, range(5, 10))).toBe(true);
  expect(isValidManualPoints(7.25, range(5, 10))).toBe(false);
  expect(isValidManualPoints(10, range(5, 10))).toBe(true);
  expect(isValidManualPoints(10.5, range(5, 10))).toBe(false);
});

const draw = (criteria: Criterion[]) => ({
  criteria,
  marks: {},
  points: null,
  note: "",
  ...range(1, 5),
});

test("a score changes only what it names", () => {
  const criteria = [criterion("a", "yes_no"), criterion("b", "count", 1, 4)];
  const first = { ...draw(criteria), ...applyScore(draw(criteria), { marks: { a: 1 } }) };
  expect(first).toMatchObject({ marks: { a: 1 }, points: null });
  const second = { ...first, ...applyScore(first, { marks: { b: 2 }, note: "Good" }) };
  expect(second).toMatchObject({ marks: { a: 1, b: 2 }, points: 4, note: "Good" });
  expect(applyScore(second, { marks: { a: null } })).toEqual({
    marks: { b: 2 },
    points: null,
    note: "Good",
  });
  // The draw itself is left alone.
  expect(second.marks).toEqual({ a: 1, b: 2 });

  const manual = { ...draw([]), points: 3.5 };
  expect(applyScore(manual, { note: "Slow" })).toMatchObject({ points: 3.5, note: "Slow" });
  expect(applyScore(manual, { points: null })).toMatchObject({ points: null });
});

test("refuses a score that doesn't fit the question", () => {
  const counted = draw([criterion("a", "count", 1, 4)]);
  expect(applyScore(counted, { points: 3 })).toBeNull();
  expect(applyScore(counted, { marks: { a: 5 } })).toBeNull();
  expect(applyScore(counted, { marks: { other: 1 } })).toBeNull();
  expect(applyScore(draw([]), { points: 0.5 })).toBeNull();
  expect(applyScore(draw([]), { marks: {} })).toBeNull();
});

test("a percentage gives a half point below the maximum, rounded down", () => {
  const minimum = (minimumPercent: number, maxPoints: number | null) =>
    slotMinimum({ hasMinimums: true, minimumPercent }, { minPoints: 1, maxPoints });
  expect(minimum(50, 10)).toBe(5);
  expect(minimum(33, 10)).toBe(3);
  expect(minimum(55, 10)).toBe(5.5);
  expect(minimum(99, 0.5)).toBe(0);
  expect(minimum(50, null)).toBe(0);
});
