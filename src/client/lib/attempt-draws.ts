import { findOwner, fixedSlotsOf } from "../../shared/fixed-slots.ts";
import { fillNumber, type NumberRange } from "../../shared/number-question.ts";
import type { ScoreInput } from "../../shared/schemas/attempt.ts";
import { calculatePoints } from "../../shared/scoring.ts";
import { isFixed } from "../../shared/slot-kinds.ts";
import type { AttemptDetail, AttemptDraw } from "./queries.ts";

/**
 * Changes with what's asked, which the draw's ID alone doesn't: its number can
 * be replaced, and so can the question a fixed slot belongs to.
 */
export const drawKey = ({ id, revision }: AttemptDraw) => `${id} ${revision}`;

/** The draws that take a score, without ones whose replacement isn't loaded yet. */
export const openDraws = ({ sections }: AttemptDetail) =>
  sections
    .flatMap(({ slots }) => slots)
    .flatMap(({ draw }) => (draw?.status === "open" ? draw : []));

/** Whether the attempt still asks what this draw did. */
export const isStillAsked = (attempt: AttemptDetail, draw: AttemptDraw) =>
  openDraws(attempt).some((other) => drawKey(other) === drawKey(draw));

/** Every slot in order, with what the ones in its section mean for it. */
export const listSlots = ({ sections }: AttemptDetail) =>
  sections.flatMap(({ title, slots }) =>
    slots.map((slot, index) => {
      const togetherWith = ({ id, linkId }: typeof slot) =>
        slots.filter((other) =>
          linkId ? other.linkId === linkId : other.id === id,
        );
      const owner = isFixed(slot)
        ? findOwner(slots, index, isFixed)
        : undefined;
      return {
        ...slot,
        sectionTitle: title,
        /** The question or whole set that a fixed slot belongs to. */
        owners: owner ? togetherWith(owner) : [],
        /** A question set fills all of these at once, and is replaced as a whole. */
        togetherIds: togetherWith(slot).map(({ id }) => id),
        fixedSlotIds: fixedSlotsOf(slots, slot).map(({ id }) => id),
      };
    }),
  );

/** Only a question's number, or the whole question or set. */
export type ReplacedPart = "number" | "question";

export interface Replacement {
  /** The question, or every question of a set. */
  replaced: AttemptDraw[];
  /** The fixed slots that belong to it, which lose their score too. */
  fixed: AttemptDraw[];
}

/** What goes when a draw's question or number is replaced. */
export function findReplacement(
  attempt: AttemptDetail,
  { id: drawId }: AttemptDraw,
  part: ReplacedPart,
): Replacement {
  const slots = listSlots(attempt);
  const slot = slots.find(({ draw }) => draw?.id === drawId);
  if (!slot) return { replaced: [], fixed: [] };
  const drawsOf = (ids: string[]) =>
    slots.flatMap(({ id, draw }) => (draw && ids.includes(id) ? draw : []));
  return {
    replaced: drawsOf(part === "number" ? [slot.id] : slot.togetherIds),
    fixed: drawsOf(slot.fixedSlotIds),
  };
}

export const updateDraw = (
  attempt: AttemptDetail,
  drawId: string,
  update: (draw: AttemptDraw) => AttemptDraw,
): AttemptDetail => ({
  ...attempt,
  sections: attempt.sections.map((section) => ({
    ...section,
    slots: section.slots.map((slot) =>
      slot.draw?.id === drawId ? { ...slot, draw: update(slot.draw) } : slot,
    ),
  })),
});

const updateDraws = (
  attempt: AttemptDetail,
  draws: AttemptDraw[],
  update: (draw: AttemptDraw) => AttemptDraw,
) =>
  draws.reduce((changed, { id }) => updateDraw(changed, id, update), attempt);

/** What the server does to the fixed slots of something it replaces. */
export const clearDraws = (attempt: AttemptDetail, draws: AttemptDraw[]) =>
  updateDraws(attempt, draws, (draw) => ({
    ...draw,
    points: null,
    note: "",
    revision: draw.revision + 1,
  }));

/** Marks draws as replaced until the ones that took their place are loaded. */
export const closeDraws = (attempt: AttemptDetail, draws: AttemptDraw[]) =>
  updateDraws(attempt, draws, (draw) => ({
    ...draw,
    status: "rerolled",
    points: null,
  }));

/** Puts changes that aren't saved back over what was loaded. */
export const keepChanges = (loaded: AttemptDetail, changed: AttemptDraw[]) =>
  changed
    .filter((draw) => isStillAsked(loaded, draw))
    .reduce(
      (attempt, { id, marks, points, note }) =>
        updateDraw(attempt, id, (draw) => ({ ...draw, marks, points, note })),
      loaded,
    );

export function applyScore(draw: AttemptDraw, input: ScoreInput): AttemptDraw {
  const note = input.note ?? draw.note;
  if (draw.criteria.length === 0) {
    const points = input.points === undefined ? draw.points : input.points;
    return { ...draw, points, note };
  }
  const marks = { ...draw.marks };
  for (const [id, mark] of Object.entries(input.marks ?? {})) {
    if (mark === null) delete marks[id];
    else marks[id] = mark;
  }
  const points = calculatePoints(draw.criteria, marks, draw);
  return { ...draw, marks, points, note };
}

/**
 * Whether a set is only called like this question. An untitled one gets the
 * name of its first question, with the range where the number goes.
 */
export const isSetNamedAfter = ({
  setTitle,
  questionText,
  minNumber,
  maxNumber,
}: { setTitle: string | null; questionText: string } & NumberRange) =>
  setTitle === fillNumber(questionText, { minNumber, maxNumber });
