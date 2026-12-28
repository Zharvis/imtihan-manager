import { isAdminRole, type InviteRole } from "../../shared/roles.ts";
import type {
  AttemptStatus,
  DrawStatus,
} from "../../shared/schemas/attempt.ts";
import type { ExamProblem } from "../../shared/schemas/exam.ts";
import { SCALE_STEPS, type CriterionKind } from "../../shared/scoring.ts";

export const ATTEMPT_STATUS_LABELS: Record<AttemptStatus, string> = {
  in_progress: "Devam ediyor",
  finished: "Bitti",
  cancelled: "İptal edildi",
};

export const DRAW_STATUS_LABELS: Record<DrawStatus, string> = {
  open: "Devam ediyor",
  scored: "Puanlandı",
  rerolled: "Değiştirildi",
  cancelled: "İptal edildi",
};

export const CRITERION_KIND_OPTIONS: { value: CriterionKind; label: string }[] =
  [
    { value: "yes_no", label: "Evet / hayır" },
    { value: "count", label: "Sayım" },
    { value: "scale", label: "Ölçek" },
  ];

export const INVITE_ROLE_OPTIONS: { value: InviteRole; label: string }[] = [
  { value: "member", label: "Sınav görevlisi" },
  { value: "admin", label: "Yönetici" },
];

export function roleLabel(role: string) {
  if (role.split(",").includes("owner")) return "Sahip";
  return isAdminRole(role) ? "Yönetici" : "Sınav görevlisi";
}

/** The marks a criterion can get. Values are strings, as the controls need. */
export function markOptions(criterion: {
  kind: CriterionKind;
  maxCount: number | null;
}) {
  switch (criterion.kind) {
    case "yes_no":
      return [
        { value: "0", label: "Hayır" },
        { value: "1", label: "Evet" },
      ];
    case "count":
      return Array.from({ length: (criterion.maxCount ?? 0) + 1 }, (_, n) => ({
        value: String(n),
        label: String(n),
      }));
    case "scale":
      return SCALE_STEPS.map((step) => ({
        value: String(step),
        label: `%${step}`,
      }));
  }
}

export function examProblemText(problem: ExamProblem) {
  switch (problem.code) {
    case "no_class":
      return "En az bir sınıf seçin.";
    case "no_section":
      return "En az bir bölüm ekleyin.";
    case "empty_section":
      return `${problem.section}. bölümde soru yok.`;
    case "slot_without_category":
      return `${problem.section}. bölümün ${problem.slot}. sorusunda kategori seçilmemiş.`;
    case "too_few_questions":
      return `“${problem.category}” kategorisinde ${problem.needed} soru gerekiyor, ${problem.available} etkin soru var.`;
  }
}
