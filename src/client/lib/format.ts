import type { PointRange } from "../../shared/scoring.ts";

const number = new Intl.NumberFormat("tr", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("tr", {
  style: "percent",
  maximumFractionDigits: 1,
});
const dateTime = new Intl.DateTimeFormat("tr", {
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatPoints = (points: number) => number.format(points);

/** Like "5–10", or only the maximum when the minimum is 0. */
export const formatPointRange = ({ minPoints, maxPoints }: PointRange) =>
  minPoints > 0
    ? `${formatPoints(minPoints)}–${formatPoints(maxPoints)}`
    : formatPoints(maxPoints);

/** Takes 0 to 100. */
export const formatPercent = (value: number) => percent.format(value / 100);

export const formatDateTime = (value: string | Date) =>
  dateTime.format(new Date(value));

const RIGHT_TO_LEFT = /\p{Script=Arabic}|\p{Script=Hebrew}/u;

/**
 * Joins names in reading order for the Turkish page. Without a left-to-right
 * mark between them, neighboring Arabic names would swap places.
 */
export const joinNames = (names: string[], separator: string) =>
  names.join(
    names.some((name) => RIGHT_TO_LEFT.test(name))
      ? separator.replace(/\S/, "\u200E$&")
      : separator,
  );

export const includesText = (text: string, search: string) =>
  text.toLocaleLowerCase("tr").includes(search.trim().toLocaleLowerCase("tr"));
