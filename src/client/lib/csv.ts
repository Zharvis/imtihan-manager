import type { AttemptStatus } from "../../shared/schemas/attempt.ts";
import { percentage } from "../../shared/scoring.ts";
import { formatDateTime } from "./format.ts";
import { ATTEMPT_STATUS_LABELS } from "./labels.ts";

type Cell = string | number | null;

const number = new Intl.NumberFormat("tr", {
  maximumFractionDigits: 2,
  useGrouping: false,
});

function formatCell(cell: Cell) {
  if (cell === null) return "";
  if (typeof cell === "number") return number.format(cell);
  // A spreadsheet would run text that starts like this as a formula.
  const text = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Semicolons, because Turkish Excel reads the comma as a decimal point. */
export const toCsv = (rows: Cell[][]) =>
  rows.map((row) => row.map(formatCell).join(";")).join("\r\n");

interface AttemptRow {
  startedAt: string;
  studentName: string;
  studentNumber: string | null;
  className: string;
  examTitle: string;
  examinerName: string;
  status: AttemptStatus;
  points: number | null;
  maxPoints: number;
}

export const attemptsCsv = (attempts: AttemptRow[]) =>
  toCsv([
    [
      "Tarih",
      "Öğrenci",
      "Öğrenci numarası",
      "Sınıf",
      "Sınav",
      "Görevli",
      "Durum",
      "Puan",
      "En yüksek puan",
      "Yüzde",
    ],
    ...attempts.map((attempt) => [
      formatDateTime(attempt.startedAt),
      attempt.studentName,
      attempt.studentNumber,
      attempt.className,
      attempt.examTitle,
      attempt.examinerName,
      ATTEMPT_STATUS_LABELS[attempt.status],
      attempt.points,
      attempt.maxPoints,
      attempt.points === null
        ? null
        : percentage(attempt.points, attempt.maxPoints),
    ]),
  ]);

export function downloadCsv(name: string, csv: string) {
  // Excel needs the byte order mark to read Turkish letters.
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
