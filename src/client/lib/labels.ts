import { isAdminRole, type InviteRole } from "../../shared/roles.ts";
import type {
  AttemptStatus,
  DrawStatus,
} from "../../shared/schemas/attempt.ts";
import type {
  ExamProblem,
  LinkPosition,
  SlotPosition,
} from "../../shared/schemas/exam.ts";
import type { QuestionType } from "../../shared/schemas/question.ts";
import { NUMBER_PLACEHOLDER } from "../../shared/number-question.ts";
import type { PlaceLevel } from "../../shared/schemas/place.ts";
import { SCALE_STEPS, type CriterionKind } from "../../shared/scoring.ts";
import { joinNames } from "./format.ts";

/** Beside a picked question or set that is archived. */
export const ARCHIVED_NOTE = "arşivde, çekilmez";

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

export const QUESTION_TYPE_OPTIONS: { value: QuestionType; label: string }[] = [
  { value: "basic", label: "Temel soru" },
  { value: "number", label: "Sayı sorusu" },
];

export const CRITERION_KIND_OPTIONS: { value: CriterionKind; label: string }[] =
  [
    { value: "yes_no", label: "Evet / hayır" },
    { value: "count", label: "Sayım" },
    { value: "scale", label: "Ölçek" },
  ];

export const PLACE_LABELS: Record<
  PlaceLevel,
  Record<"add" | "create" | "edit" | "name" | "parent" | "confirmDelete", string>
> = {
  field: {
    add: "Alan ekle",
    create: "Yeni alan",
    edit: "Alanı düzenle",
    name: "Alan adı",
    parent: "",
    confirmDelete: "Alan silinsin mi?",
  },
  course: {
    add: "Ders ekle",
    create: "Yeni ders",
    edit: "Dersi düzenle",
    name: "Ders adı",
    parent: "Bağlı olduğu alan",
    confirmDelete: "Ders silinsin mi?",
  },
  topic: {
    add: "Konu ekle",
    create: "Yeni konu",
    edit: "Konuyu düzenle",
    name: "Konu adı",
    parent: "Bağlı olduğu ders",
    confirmDelete: "Konu silinsin mi?",
  },
};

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

const list = new Intl.ListFormat("tr");

/** Like "1. bölümün 2. sorusu ve 2. bölümün 1. sorusu". */
export const slotList = (slots: SlotPosition[]) =>
  list.format(
    slots.map(({ section, slot }) => `${section}. bölümün ${slot}. sorusu`),
  );

/** Like "1. bölümün 2–4. soruları". */
export const linkList = (links: LinkPosition[]) =>
  list.format(
    links.map(
      ({ section, slot, length }) =>
        `${section}. bölümün ${slotRange(slot, length)} soruları`,
    ),
  );

/** Like "2–4.", counting from the first of the linked slots. */
export const slotRange = (first: number, length: number) =>
  `${first}–${first + length - 1}.`;

export function examProblemText(problem: ExamProblem) {
  switch (problem.code) {
    case "no_class":
      return "En az bir sınıf seçin.";
    case "no_section":
      return "En az bir bölüm ekleyin.";
    case "empty_section":
      return `${problem.section}. bölümde soru yok.`;
    case "slot_without_points":
      return `${slotList([problem])} için puan girin.`;
    case "minimum_not_below_maximum":
      return `${slotList([problem])} için en düşük puan, en yüksek puandan küçük olmalı.`;
    case "slot_without_heading":
      return `${slotList([problem])} için başlık yazın.`;
    case "slot_without_number":
      return `${slotList([problem])} için, metinde sayının çıkacağı yere ${NUMBER_PLACEHOLDER} yazın.`;
    case "slot_without_range":
      return `${slotList([problem])} için sayı aralığını girin. En büyük sayı, en küçük sayıdan büyük olmalı.`;
    case "slot_without_questions":
      return `${slotList([problem])} için etkin soru seçilmemiş.`;
    case "too_few_questions":
      return `${slotList(problem.slots)} için toplam ${problem.available} farklı soru seçilmiş, en az ${problem.slots.length} gerekiyor.`;
    case "links_without_sets":
      return `${linkList([problem])} için etkin soru seti seçilmemiş.`;
    case "sets_dont_fit":
      return `${linkList([problem])} için seçilen şu setlerde ${problem.length} soru yok: ${joinNames(
        problem.sets.map((name) => `“${name}”`),
        ", ",
      )}. Seçimden çıkarın ya da soru sayısını değiştirin.`;
    case "too_few_sets":
      return `${linkList(problem.links)} için toplam ${problem.available} farklı soru seti seçilmiş, en az ${problem.links.length} gerekiyor.`;
  }
}
