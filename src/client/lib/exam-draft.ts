import { toSlotInput, type LoadedSlot } from "../../shared/exam-structure.ts";
import type { NumberRange } from "../../shared/number-question.ts";
import { countSlots, MAX_SLOTS } from "../../shared/schemas/exam.ts";
import { SET_LENGTH } from "../../shared/schemas/question-set.ts";
import { isLinked } from "../../shared/slot-kinds.ts";
import { ARCHIVED_NOTE, slotRange } from "./labels.ts";
import type { ArchivableQuestion, BankSet } from "./places.ts";
import type { SlotPoints } from "./slots.ts";

export interface SlotDraft extends SlotPoints {
  id: string;
  questionIds: string[];
}

/** Linked slots, which one question set fills. */
export interface LinkDraft {
  id: string;
  linkedPoints: SlotPoints[];
  setIds: string[];
}

/** A fixed slot, which asks every student its heading. */
export interface FixedDraft extends SlotPoints {
  id: string;
  heading: string;
}

/** A number question written in the exam, without the bank. */
export interface NumberDraft extends SlotPoints, NumberRange {
  id: string;
  numberText: string;
}

export type ItemDraft = SlotDraft | LinkDraft | FixedDraft | NumberDraft;

export interface SectionDraft {
  id: string;
  title: string;
  slots: ItemDraft[];
}

let newRows = 0;
const newId = () => `new-${newRows++}`;

/** The sections of a loaded exam, to edit. */
export const openSections = (
  sections: { id: string; title: string; slots: LoadedSlot[] }[],
): SectionDraft[] =>
  sections.map(({ id, title, slots }) => ({
    id,
    title,
    slots: slots.map(toSlotInput),
  }));

const savedPoints = ({ minPoints, maxPoints }: SlotPoints) => ({
  minPoints: minPoints ?? 0,
  maxPoints,
});

/** Without its ID, which only the editor needs. */
const savedItem = (item: ItemDraft) => ({
  ...(isLinked(item)
    ? { ...item, linkedPoints: item.linkedPoints.map(savedPoints) }
    : { ...item, ...savedPoints(item) }),
  id: undefined,
});

/** The sections as they're saved. */
export const savedSections = (sections: SectionDraft[]) =>
  sections.map(({ title, slots }) => ({ title, slots: slots.map(savedItem) }));

export const newSection = (sections: SectionDraft[]): SectionDraft => ({
  id: newId(),
  title: `Bölüm ${sections.length + 1}`,
  slots: [],
});

const NEW_POINTS: SlotPoints = { minPoints: 0, maxPoints: null };
const NEW_LINK_LENGTH = 3;

const NEW_ITEMS = {
  question: { ...NEW_POINTS, questionIds: [] },
  set: {
    linkedPoints: Array<SlotPoints>(NEW_LINK_LENGTH).fill(NEW_POINTS),
    setIds: [],
  },
  fixed: { ...NEW_POINTS, heading: "" },
  number: { ...NEW_POINTS, numberText: "", minNumber: null, maxNumber: null },
};
export type ItemKind = keyof typeof NEW_ITEMS;

export const newItem = (kind: ItemKind): ItemDraft => ({
  id: newId(),
  ...NEW_ITEMS[kind],
});

export const copyItem = (item: ItemDraft): ItemDraft => ({
  ...item,
  id: newId(),
});

/** Whether a section has room for a new item, or for a copy of this one. */
export const hasRoomFor = (slots: ItemDraft[], item: ItemKind | ItemDraft) =>
  countSlots([...slots, typeof item === "string" ? NEW_ITEMS[item] : item]) <=
  MAX_SLOTS;

/** How many questions a set for these linked slots can have in their section. */
export function linkLengths(slots: ItemDraft[], link: LinkDraft) {
  const room = MAX_SLOTS - countSlots(slots) + link.linkedPoints.length;
  const { min, max } = SET_LENGTH;
  return Array.from(
    { length: Math.min(max, room) - min + 1 },
    (_, index) => index + min,
  );
}

/** Points belong to the position, so the first ones keep theirs. */
export const resizeLink = (link: LinkDraft, length: number): LinkDraft => ({
  ...link,
  linkedPoints: Array.from(
    { length },
    (_, index) => link.linkedPoints[index] ?? NEW_POINTS,
  ),
});

/** The active questions, and picked ones that are archived, to take out. */
export const pickableQuestions = (
  questions: ArchivableQuestion[],
  { questionIds }: SlotDraft,
) =>
  questions
    .filter(({ id, archived }) => !archived || questionIds.includes(id))
    .map((question) =>
      question.archived ? { ...question, note: ARCHIVED_NOTE } : question,
    );

const fits = (set: BankSet, { linkedPoints }: LinkDraft) =>
  set.length === linkedPoints.length;

/** The picked sets with more or fewer questions than there are linked slots. */
export const misfitsOf = (sets: BankSet[], link: LinkDraft) =>
  sets.filter((set) => link.setIds.includes(set.id) && !fits(set, link));

/** The sets that fill these slots, and picked ones that can't, to take out. */
export const pickableSets = (sets: BankSet[], link: LinkDraft) =>
  sets
    .filter(
      (set) => link.setIds.includes(set.id) || (fits(set, link) && !set.archived),
    )
    .map((set) => ({
      ...set,
      note: [
        `${set.length} soru`,
        !fits(set, link) && "bu sıralara uymuyor",
        set.archived && ARCHIVED_NOTE,
      ]
        .filter(Boolean)
        .join(" · "),
    }));

export const slotName = (section: number, slot: number) =>
  `${section + 1}. bölüm, ${slot}. soru`;
export const itemName = (section: number, first: number, item: ItemDraft) =>
  isLinked(item)
    ? `${section + 1}. bölüm, ${slotRange(first, item.linkedPoints.length)} soru`
    : slotName(section, first);
