import { countColumns, type QuestionPart, type TableRow } from "./question-rows.ts";
import type { SetColumnRole } from "./set-rows.ts";
import type { StudentPart } from "./student-rows.ts";

export const PART_LABELS: Record<QuestionPart, string> = {
  text: "Soru metni",
  modelAnswer: "Örnek cevap",
  field: "Alan",
  course: "Ders",
  topic: "Konu",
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

const shorten = (text: string) =>
  text.length > 40 ? `${text.slice(0, 40).trimEnd()}…` : text;

/** A list's columns to choose from, each with a sample. */
export const columnItems = (table: TableRow[]) =>
  Array.from({ length: countColumns(table) }, (_, index) => {
    const sample = table.find(({ cells }) => cells[index])?.cells[index] ?? "";
    return {
      value: String(index),
      label: `${index + 1}. sütun${sample && `: ${shorten(sample)}`}`,
    };
  });
