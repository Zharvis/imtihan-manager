import type { NumberRange } from "../../shared/number-question.ts";
import { isLinked } from "../../shared/slot-kinds.ts";
import { slotRange } from "./labels.ts";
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

export const slotName = (section: number, slot: number) =>
  `${section + 1}. bölüm, ${slot}. soru`;
export const itemName = (section: number, first: number, item: ItemDraft) =>
  isLinked(item)
    ? `${section + 1}. bölüm, ${slotRange(first, item.linkedPoints.length)} soru`
    : slotName(section, first);
