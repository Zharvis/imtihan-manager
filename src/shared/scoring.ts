import type { ScoreInput } from "./schemas/attempt.js";

export const CRITERION_KINDS = ["yes_no", "count", "scale"] as const;
export type CriterionKind = (typeof CRITERION_KINDS)[number];

export const SCALE_STEPS = [0, 25, 50, 75, 100] as const;

export interface Criterion {
  id: string;
  label: string;
  kind: CriterionKind;
  weight: number;
  /** How many there are to name. Only for the count kind. */
  maxCount: number | null;
}

/** By criterion ID: 0 or 1 for yes/no, the number named, or a percentage. */
export type Marks = Record<string, number>;

/** What a question can earn once it's scored. */
export interface PointRange {
  minPoints: number;
  maxPoints: number;
}

/** How an exam sets the fewest points of its slots. */
export interface MinimumRule {
  /** Without them, every slot starts at 0. */
  hasMinimums: boolean;
  /** Of each slot's maximum. Null when each slot sets its own minimum. */
  minimumPercent: number | null;
}

/**
 * The fewest points a slot gets under its exam's rule. A percentage is rounded
 * down to a half point, so it always stays below the maximum.
 */
export function slotMinimum<T extends number | null>(
  { hasMinimums, minimumPercent }: MinimumRule,
  { minPoints, maxPoints }: { minPoints: T; maxPoints: number | null },
): T | number {
  if (!hasMinimums) return 0;
  if (minimumPercent === null) return minPoints;
  return Math.floor(((maxPoints ?? 0) * 2 * minimumPercent) / 100) / 2;
}

/** Nearest half point, with quarters going up. */
export function roundToHalf(points: number) {
  // The epsilon keeps a quarter that floating point left just short, like 2.2499999999.
  return Math.round(points * 2 + 1e-9) / 2;
}

/** One criterion's unrounded share of the points that criteria decide. */
export function criterionPoints(
  weight: number,
  weights: number[],
  points: number,
) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  return total > 0 ? (weight / total) * points : 0;
}

export function isValidMark(
  { kind, maxCount }: Pick<Criterion, "kind" | "maxCount">,
  mark: number,
) {
  switch (kind) {
    case "yes_no":
      return mark === 0 || mark === 1;
    case "count":
      return Number.isInteger(mark) && mark >= 0 && mark <= (maxCount ?? 0);
    case "scale":
      return SCALE_STEPS.some((step) => step === mark);
  }
}

function fraction({ kind, maxCount }: Criterion, mark: number) {
  switch (kind) {
    case "yes_no":
      return mark;
    case "count":
      return maxCount ? mark / maxCount : 0;
    case "scale":
      return mark / 100;
  }
}

/** A question's points, or null until every criterion has a mark. */
export function calculatePoints(
  criteria: Criterion[],
  marks: Marks,
  { minPoints, maxPoints }: PointRange,
) {
  if (criteria.length === 0) return null;
  const weights = criteria.map(({ weight }) => weight);
  let earned = 0;
  for (const criterion of criteria) {
    const mark = marks[criterion.id];
    if (mark === undefined) return null;
    earned +=
      criterionPoints(criterion.weight, weights, maxPoints - minPoints) *
      fraction(criterion, mark);
  }
  return roundToHalf(minPoints + earned);
}

export function isValidManualPoints(
  points: number,
  { minPoints, maxPoints }: PointRange,
) {
  return (
    points >= minPoints && points <= maxPoints && Number.isInteger(points * 2)
  );
}

interface ScorableDraw extends PointRange {
  criteria: Criterion[];
  marks: Marks;
  points: number | null;
  note: string;
}

/**
 * The draw's new marks, points and note, or null if the score isn't valid.
 * With criteria, points are always calculated.
 */
export function applyScore(draw: ScorableDraw, input: ScoreInput) {
  const note = input.note ?? draw.note;
  if (draw.criteria.length === 0) {
    const points = input.points === undefined ? draw.points : input.points;
    if (
      input.marks !== undefined ||
      (points !== null && !isValidManualPoints(points, draw))
    ) {
      return null;
    }
    return { marks: draw.marks, points, note };
  }

  if (input.points !== undefined) return null;
  const marks = { ...draw.marks };
  for (const [criterionId, mark] of Object.entries(input.marks ?? {})) {
    const criterion = draw.criteria.find(({ id }) => id === criterionId);
    if (!criterion || (mark !== null && !isValidMark(criterion, mark))) {
      return null;
    }
    if (mark === null) delete marks[criterionId];
    else marks[criterionId] = mark;
  }
  return { marks, points: calculatePoints(draw.criteria, marks, draw), note };
}

export function percentage(points: number, maxPoints: number) {
  return maxPoints > 0 ? (points / maxPoints) * 100 : 0;
}
