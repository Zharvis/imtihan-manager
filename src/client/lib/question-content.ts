import type { QuestionInput } from "../../shared/schemas/question.ts";
import type { CriterionKind } from "../../shared/scoring.ts";

export interface CriterionDraft {
  id: string;
  label: string;
  kind: CriterionKind;
  weight: number | null;
  maxCount: number | null;
}

/** What someone writes for a question, alone or in a set. */
export interface QuestionContent {
  text: string;
  modelAnswer: string;
  criteria: CriterionDraft[];
}

export const contentInput = ({
  text,
  modelAnswer,
  criteria,
}: QuestionContent): Omit<QuestionInput, "placeId"> => ({
  text,
  modelAnswer,
  criteria: criteria.map(({ label, kind, weight, maxCount }) => {
    const base = { label, weight: weight ?? undefined };
    return kind === "count"
      ? { ...base, kind, maxCount: maxCount ?? 1 }
      : { ...base, kind };
  }),
});
