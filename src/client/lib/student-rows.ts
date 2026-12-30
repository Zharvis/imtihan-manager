import { bulkStudentRowSchema } from "../../shared/schemas/student.ts";
import {
  countColumns,
  readSource,
  splitCells,
  type Source,
  type TableRow,
} from "./question-rows.ts";

export const STUDENT_PARTS = [
  "firstName",
  "lastName",
  "className",
  "studentNumber",
] as const;
export type StudentPart = (typeof STUDENT_PARTS)[number];

/** Without a source of its own, the last name is split off the first name's. */
export type StudentSources = Record<StudentPart, Source>;

type Column = StudentPart | "fullName";

export interface StudentRow extends Record<StudentPart, string> {
  row: number;
  problem: string | null;
}

const HEADERS: Record<string, Column> = {
  ad: "firstName",
  adı: "firstName",
  isim: "firstName",
  soyad: "lastName",
  soyadı: "lastName",
  soyisim: "lastName",
  adsoyad: "fullName",
  adısoyadı: "fullName",
  öğrenci: "fullName",
  öğrenciadısoyadı: "fullName",
  no: "studentNumber",
  numara: "studentNumber",
  numarası: "studentNumber",
  okulno: "studentNumber",
  okulnumarası: "studentNumber",
  öğrencino: "studentNumber",
  öğrencinumarası: "studentNumber",
  sınıf: "className",
  sınıfı: "className",
  sınıfşube: "className",
};

const readHeader = (table: TableRow[]) =>
  (table[0]?.cells ?? []).map(
    (cell) => HEADERS[cell.toLocaleLowerCase("tr").replace(/[^\p{L}]/gu, "")],
  );

const namesStudents = (columns: (Column | undefined)[]) =>
  columns.some((column) => column?.endsWith("Name") && column !== "className");

/** Reads rows copied from a spreadsheet, or typed with commas or semicolons. */
export function readStudentTable(text: string): TableRow[] {
  const separator =
    (["\t", ";"] as const).find((mark) => text.includes(mark)) ?? ",";
  return splitCells(text, separator)
    .map(({ row, cells }) => ({
      row,
      // Typed quotes can have spaces around them, which splitting leaves alone.
      cells: cells.map((cell) => cell.replace(/^"(.*)"$/s, "$1").trim()),
    }))
    .filter(({ cells }) => cells.some(Boolean));
}

/** Whether the first row names the columns. */
export const looksLikeStudentHeader = (table: TableRow[]) =>
  namesStudents(readHeader(table));

function defaultColumns(rows: TableRow[]): Column[] {
  const joined = rows.filter(
    ({ cells }) =>
      /\s/.test(cells[0] ?? "") && (!cells[1] || /\d/.test(cells[1])),
  );
  return joined.length > rows.length / 2
    ? ["fullName", "className", "studentNumber"]
    : ["firstName", "lastName", "className", "studentNumber"];
}

/** Finds the columns by their header, or else by their order. */
export function guessStudentSources(
  table: TableRow[],
  hasHeader: boolean,
): StudentSources {
  const header = hasHeader ? readHeader(table) : [];
  const columns = namesStudents(header)
    ? header
    : defaultColumns(table.slice(hasHeader ? 1 : 0));
  const find = (part: Column): Source => {
    const column = columns.indexOf(part);
    return column >= 0 && column < countColumns(table) ? { column } : null;
  };
  const names = { firstName: find("firstName"), lastName: find("lastName") };
  const fullName = find("fullName");
  return {
    ...(fullName && !(names.firstName && names.lastName)
      ? { firstName: fullName, lastName: null }
      : names),
    className: find("className"),
    studentNumber: find("studentNumber"),
  };
}

const columnOf = (source: Source) =>
  source && "column" in source ? source.column : null;

export function readStudents(
  table: TableRow[],
  sources: StudentSources,
  { hasHeader, needsClass }: { hasHeader: boolean; needsClass: boolean },
): StudentRow[] {
  const isJoined =
    sources.firstName !== null &&
    (!sources.lastName ||
      columnOf(sources.lastName) === columnOf(sources.firstName));
  return table.slice(hasHeader ? 1 : 0).map(({ row, cells }) => {
    const name = readSource(sources.firstName, cells);
    // The last word is the surname, so second names stay with the first.
    const [, first, last] = (isJoined && /^(.*)\s+(\S+)$/s.exec(name)) || [
      "",
      name,
      isJoined ? "" : readSource(sources.lastName, cells),
    ];
    const student = {
      firstName: first!,
      lastName: last!,
      className: readSource(sources.className, cells),
      studentNumber: readSource(sources.studentNumber, cells),
    };
    return { row, ...student, problem: findProblem(student, needsClass) };
  });
}

function findProblem(
  student: Record<StudentPart, string>,
  needsClass: boolean,
) {
  if (!student.firstName) return "Ad eksik";
  if (!student.lastName) return "Soyad eksik";
  if (needsClass && !student.className) return "Sınıf eksik";
  return bulkStudentRowSchema.safeParse(student).success
    ? null
    : "Metin çok uzun";
}
