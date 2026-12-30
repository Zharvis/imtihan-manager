import type {
  QuestionContentInput,
  QuestionType,
} from "../../shared/schemas/question.ts";
import type { NumberRange } from "../../shared/number-question.ts";
import type { CriterionKind } from "../../shared/scoring.ts";

export interface CriterionDraft {
  id: string;
  label: string;
  kind: CriterionKind;
  weight: number | null;
  maxCount: number | null;
}

/** What someone writes for a question, alone or in a set. */
export interface QuestionContent extends NumberRange {
  type: QuestionType;
  text: string;
  modelAnswer: string;
  criteria: CriterionDraft[];
}

export const EMPTY_CONTENT: QuestionContent = {
  type: "basic",
  text: "",
  minNumber: null,
  maxNumber: null,
  modelAnswer: "",
  criteria: [],
};

export const contentInput = ({
  type,
  text,
  minNumber,
  maxNumber,
  modelAnswer,
  criteria,
}: QuestionContent): QuestionContentInput => ({
  type,
  text,
  // A range typed before the type was changed back doesn't count.
  ...(type === "number" && { minNumber, maxNumber }),
  modelAnswer,
  criteria: criteria.map(({ label, kind, weight, maxCount }) => {
    const base = { label, weight: weight ?? undefined };
    return kind === "count"
      ? { ...base, kind, maxCount: maxCount ?? 1 }
      : { ...base, kind };
  }),
});
