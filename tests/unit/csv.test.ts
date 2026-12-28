import { expect, test } from "vitest";
import { attemptsCsv, toCsv } from "../../src/client/lib/csv.js";

test("quotes what needs it, and writes numbers the Turkish way", () => {
  expect(toCsv([["a;b", 'say "x"', 2.5, 1234, null]])).toBe(
    '"a;b";"say ""x""";2,5;1234;',
  );
});

test("keeps a spreadsheet from running text as a formula", () => {
  expect(toCsv([["=1+1", "@x", "-3", -3]])).toBe("'=1+1;'@x;'-3;-3");
});

test("an unfinished attempt has no points, rather than 0", () => {
  const row = {
    startedAt: "2026-05-01T09:00:00.000Z",
    studentName: "Ayşe Yılmaz",
    studentNumber: "101",
    className: "9-A",
    examTitle: "Fen",
    examinerName: "Can",
    status: "in_progress" as const,
    points: null,
    maxPoints: 4,
  };
  const [, open, done] = attemptsCsv([
    row,
    { ...row, status: "finished", points: 2.5 },
  ]).split("\r\n");
  expect(open).toMatch(/;Ayşe Yılmaz;101;9-A;Fen;Can;Devam ediyor;;4;$/);
  expect(done).toMatch(/;Bitti;2,5;4;62,5$/);
});
