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

/** Nearest half point, with quarters going up. */
export function roundToHalf(points: number) {
  // The epsilon keeps a quarter that floating point left just short, like 2.2499999999.
  return Math.round(points * 2 + 1e-9) / 2;
}

/** The unrounded points one criterion is worth. */
export function criterionPoints(
  weight: number,
  weights: number[],
  maxPoints: number,
) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  return total > 0 ? (weight / total) * maxPoints : 0;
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
  maxPoints: number,
) {
  if (criteria.length === 0) return null;
  const weights = criteria.map(({ weight }) => weight);
  let points = 0;
  for (const criterion of criteria) {
    const mark = marks[criterion.id];
    if (mark === undefined) return null;
    points +=
      criterionPoints(criterion.weight, weights, maxPoints) *
      fraction(criterion, mark);
  }
  return roundToHalf(points);
}

export function isValidManualPoints(points: number, maxPoints: number) {
  return points >= 0 && points <= maxPoints && Number.isInteger(points * 2);
}

export function percentage(points: number, maxPoints: number) {
  return maxPoints > 0 ? (points / maxPoints) * 100 : 0;
}
