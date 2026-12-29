import { bulkStudentRowSchema } from "../../shared/schemas/student.ts";

type Column = "firstName" | "lastName" | "fullName" | "studentNumber" | "className";

export interface StudentRow {
  line: number;
  firstName: string;
  lastName: string;
  studentNumber: string;
  className: string;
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

const readHeader = (cells: string[]) => {
  const columns = cells.map(
    (cell) => HEADERS[cell.toLocaleLowerCase("tr").replace(/[^\p{L}]/gu, "")],
  );
  return columns.some((column) => column?.endsWith("Name") && column !== "className")
    ? columns
    : null;
};

function defaultColumns(cells: string[]): Column[] {
  const joinedName = !cells[1] || /\d/.test(cells[1]);
  return joinedName && /\s/.test(cells[0] ?? "")
    ? ["fullName", "className", "studentNumber"]
    : ["firstName", "lastName", "className", "studentNumber"];
}

/** Reads rows copied from a spreadsheet, or typed with commas or semicolons. */
export function parseStudentRows(text: string, needsClass: boolean): StudentRow[] {
  const separator = ["\t", ";"].find((mark) => text.includes(mark)) ?? ",";
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((line, index) => ({
      line: index + 1,
      cells: line
        .split(separator)
        .map((cell) => cell.trim().replace(/^"(.*)"$/, "$1").trim()),
    }))
    .filter(({ cells }) => cells.some(Boolean));

  const header = lines[0] ? readHeader(lines[0].cells) : null;
  return (header ? lines.slice(1) : lines).map(({ line, cells }) => {
    const columns = header ?? defaultColumns(cells);
    const cell = (column: Column) => cells[columns.indexOf(column)] ?? "";
    // The last word is the surname, so second names stay with the first.
    const [, first, last] = /^(.*)\s+(\S+)$/.exec(cell("fullName")) ?? [
      "",
      cell("fullName"),
      "",
    ];
    const row = {
      firstName: cell("firstName") || first!,
      lastName: cell("lastName") || last!,
      studentNumber: cell("studentNumber"),
      className: cell("className"),
    };
    return { line, ...row, problem: findProblem(row, needsClass) };
  });
}

function findProblem(
  row: Omit<StudentRow, "line" | "problem">,
  needsClass: boolean,
) {
  if (!row.firstName) return "Ad eksik";
  if (!row.lastName) return "Soyad eksik";
  if (needsClass && !row.className) return "Sınıf eksik";
  return bulkStudentRowSchema.safeParse(row).success ? null : "Metin çok uzun";
}
