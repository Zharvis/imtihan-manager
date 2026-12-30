import type { PlaceLevel } from "../../shared/schemas/place.ts";
import type { QuestionPart } from "./question-rows.ts";
import type { SetColumnRole } from "./set-rows.ts";
import type { StudentPart } from "./student-rows.ts";

export const PART_LABELS: Record<QuestionPart, string> = {
  text: "Soru metni",
  modelAnswer: "Örnek cevap",
  field: "Alan",
  course: "Ders",
  topic: "Konu",
};

/** Above the saved names in a select. */
export const SAVED_LABELS: Record<PlaceLevel | "className", string> = {
  field: "Kayıtlı alanlar",
  course: "Kayıtlı dersler",
  topic: "Kayıtlı konular",
  className: "Kayıtlı sınıflar",
};

export const STUDENT_PART_LABELS: Record<StudentPart, string> = {
  firstName: "Ad",
  lastName: "Soyad",
  className: "Sınıf",
  studentNumber: "Numara",
};

export const SET_COLUMN_LABELS: Record<SetColumnRole, string> = {
  text: "Soru",
  modelAnswer: "Cevap",
  skip: "Kullanma",
};
