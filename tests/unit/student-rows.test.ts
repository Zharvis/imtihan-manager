import { expect, test } from "vitest";
import { parseStudentRows } from "../../src/client/lib/student-rows.js";

const read = (text: string, needsClass = false) =>
  parseStudentRows(text, needsClass).map((row) => [
    row.firstName,
    row.lastName,
    row.studentNumber,
    row.className,
    row.problem,
  ]);

test("reads columns in the default order, with any separator", () => {
  const rows = [
    ["Ayşe Nur", "Yılmaz", "12", "9-A", null],
    ["Ali", "Kaya", "", "9-B", null],
  ];
  for (const separator of ["\t", ";", ","]) {
    const text = [
      ["Ayşe Nur", "Yılmaz", "9-A", "12"],
      ["Ali", ' "Kaya" ', "9-B"],
    ]
      .map((cells) => cells.join(separator))
      .join("\r\n");
    expect(read(`${text}\r\n\r\n`, true)).toEqual(rows);
  }
});

test("follows a header row and ignores columns it doesn't know", () => {
  expect(
    read("S.No\tÖğrenci No\tADI\tSOYADI\tCinsiyeti\tSINIFI\n1\t45\tIşıl\tÇelik\tKız\t9-A"),
  ).toEqual([["Işıl", "Çelik", "45", "9-A", null]]);
  expect(read("No\tAdı Soyadı\n45\tAyşe Nur Yılmaz")).toEqual([
    ["Ayşe Nur", "Yılmaz", "45", "", null],
  ]);
});

test("splits full names at the last word", () => {
  expect(read("Ayşe Nur Yılmaz\nAli Kaya, 9-A, 12\nCan Er, 9-B")).toEqual([
    ["Ayşe Nur", "Yılmaz", "", "", null],
    ["Ali", "Kaya", "12", "9-A", null],
    ["Can", "Er", "", "9-B", null],
  ]);
});

test("reports what's wrong with a row, by its line in the text", () => {
  const rows = parseStudentRows(
    `\nAli\n,Kaya\nAli,Kaya\n${"x".repeat(201)},Kaya,9-A`,
    true,
  );
  expect(rows.map(({ line, problem }) => [line, problem])).toEqual([
    [2, "Soyad eksik"],
    [3, "Ad eksik"],
    [4, "Sınıf eksik"],
    [5, "Metin çok uzun"],
  ]);
});
