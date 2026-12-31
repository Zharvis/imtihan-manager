import type { NumberRange } from "./number-question.js";
import { isLinked, isWrittenInExam } from "./slot-kinds.js";

interface Points {
  minPoints: number;
  maxPoints: number | null;
}
type Picked = { id: string }[];

/** A slot of an exam, or its linked slots, as they're loaded. */
export type LoadedSlot = { id: string } & (
  | { linkedPoints: Points[]; sets: Picked }
  | (Points & { questions: Picked })
  | (Points & { heading: string })
  | (Points & NumberRange & { numberText: string })
);

const idsOf = (picked: Picked) => picked.map(({ id }) => id);

/** The slot as it's edited and saved, with only the IDs of what was picked. */
export function toSlotInput(slot: LoadedSlot) {
  if (isLinked(slot)) {
    const { sets, ...linked } = slot;
    return { ...linked, setIds: idsOf(sets) };
  }
  if (isWrittenInExam(slot)) return slot;
  const { questions, ...single } = slot;
  return { ...single, questionIds: idsOf(questions) };
}
