import { expect, test } from "vitest";
import { readList } from "../../src/client/lib/pasted-list.js";
import {
  findNewClasses,
  studentList,
  type StudentSources,
} from "../../src/client/lib/student-rows.js";

const parse = (
  text: string,
  needsClass: boolean,
  sources?: Partial<StudentSources>,
) => readList(text, { sources }, studentList([], { needsClass })).rows;

const read = (
  text: string,
  needsClass = false,
  choices?: Partial<StudentSources>,
) =>
  parse(text, needsClass, choices).map((row) => [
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

test("keeps a quoted cell with line breaks or separators in one row", () => {
  for (const separator of ["\t", ";", ","]) {
    const text = [
      ["Ad Soyad", "Not", '"Okul\nNo"'],
      ["Ayşe Yılmaz", `"Velisi${separator}\r\n""salı"" arayacak"`, "12"],
      ["Ali Kaya", "", "13"],
    ]
      .map((cells) => cells.join(separator))
      .join("\r\n");
    expect(read(text)).toEqual([
      ["Ayşe", "Yılmaz", "12", "", null],
      ["Ali", "Kaya", "13", "", null],
    ]);
    expect(parse(text, false).map(({ row }) => row)).toEqual([2, 3]);
  }
});

test("doesn't read ditto marks as quotes around several rows", () => {
  for (const separator of ["\t", ";", ","]) {
    const text = [
      ["Ali", "Kaya", "9-A", "1"],
      ["Ayşe", "Can", '"', "2"],
      ["Veli", "Er", '"', "3"],
    ];
    const names = [
      ["Ali", "Kaya", "1", "9-A", null],
      ["Ayşe", "Can", "2", '"', null],
      ["Veli", "Er", "3", '"', null],
    ];
    const join = (rows: string[][]) =>
      rows.map((cells) => cells.join(separator)).join("\n");
    expect(read(join(text))).toEqual(names);
    // Without numbers, the marks end their rows.
    expect(read(join(text.map((cells) => cells.slice(0, 3))))).toEqual(
      names.map(([first, last, , className]) => [first, last, "", className, null]),
    );
  }
});

test("reads names with line breaks, and skips rows of empty quotes", () => {
  expect(read('Ad Soyad\tSınıf\n"Ali\nVeli Kaya"\t9-A')).toEqual([
    ["Ali\nVeli", "Kaya", "", "9-A", null],
  ]);
  expect(read('Ali,Kaya,9-A\n"" , ""\nAyşe,Can,9-A')).toHaveLength(2);
});

test("takes chosen columns", () => {
  expect(
    read("1\tKaya\tAli\tHafızlık", true, {
      firstName: { column: 2 },
      lastName: { column: 1 },
      className: { column: 3 },
      studentNumber: null,
    }),
  ).toEqual([["Ali", "Kaya", "", "Hafızlık", null]]);
  const joined = ["Ayşe Nur", "Yılmaz", "", "", null];
  for (const lastName of [null, { column: 1 }]) {
    expect(
      read("1\tAyşe Nur Yılmaz", false, {
        firstName: { column: 1 },
        lastName,
        className: null,
      }),
    ).toEqual([joined]);
  }
});

test("reports what's wrong with a row, by its line in the text", () => {
  const rows = parse(
    `\nAli\n,Kaya\nAli,Kaya\n${"x".repeat(201)},Kaya,9-A`,
    true,
  );
  expect(rows.map(({ row, problem }) => [row, problem])).toEqual([
    [2, "Soyad eksik"],
    [3, "Ad eksik"],
    [4, "Sınıf eksik"],
    [5, "Metin çok uzun"],
  ]);
});

test("a chosen class that's gone is dropped, but a typed one can be new", () => {
  const read = (names: string[], className: StudentSources["className"]) =>
    readList(
      "Ali\tKaya",
      { sources: { className } },
      studentList(names.map((name) => ({ name })), { needsClass: true }),
    );
  const chosen = { value: "9-A", saved: true };
  expect(read(["9-a"], chosen).sources.className).toEqual({
    value: "9-a",
    saved: true,
  });
  expect(read(["9-a", "9-A"], chosen).sources.className).toEqual(chosen);
  expect(read(["9-B"], chosen)).toMatchObject({
    sources: { className: null },
    saved: { className: ["9-B"] },
    isReady: false,
  });
  expect(read(["9-B"], { value: "9-A" }).isReady).toBe(true);
});

test("names the classes that usable rows would create", () => {
  const rows = parse("Ali,Kaya,9-A\nCan,Er,9-B\nEce,Ak,9-b\nEfe,,9-C", true);
  expect(findNewClasses(rows, [{ name: "9-a" }])).toEqual(["9-B"]);
});
