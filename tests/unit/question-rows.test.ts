import { expect, test } from "vitest";
import {
  guessSources,
  looksLikeHeader,
  readQuestions,
  readTable,
  withPlace,
  type Sources,
} from "../../src/client/lib/question-rows.js";

function read(text: string, choices: Partial<Sources> = {}, path: string[] = []) {
  const table = readTable(text);
  const hasHeader = looksLikeHeader(table);
  const sources = {
    ...withPlace(guessSources(table, hasHeader), path),
    ...choices,
  };
  return readQuestions(table, sources, hasHeader).map((row) => [
    row.field,
    row.course,
    row.topic,
    row.text,
    row.modelAnswer,
    row.problem,
  ]);
}

test("reads columns by their number when there's no header", () => {
  expect(read("Neden?")).toEqual([["", "", "", "Neden?", "", null]]);
  expect(read("K\tNeden?", {}, ["A", "D"])).toEqual([
    ["A", "D", "K", "Neden?", "", null],
  ]);
  expect(read("A\tD\tK\tNeden?")).toEqual([["A", "D", "K", "Neden?", "", null]]);
  expect(read("A\tD\tK\tNeden?\tÇünkü\tx")).toEqual([
    ["A", "D", "K", "Neden?", "Çünkü", null],
  ]);
});

test("follows a header row and ignores columns it doesn't know", () => {
  expect(read("No\tSORU\tCevabı\tKONUSU\tDers Adı\tAlan\n1\tS\tC\tK\tD\tA")).toEqual([
    ["A", "D", "K", "S", "C", null],
  ]);
  expect(read("Soru\nNeden?")).toEqual([["", "", "", "Neden?", "", null]]);
});

test("takes chosen columns and typed values", () => {
  expect(
    read("D\tK\tNeden?", {
      field: { value: " A " },
      course: { column: 1 },
      topic: { column: 0 },
    }),
  ).toEqual([["A", "K", "D", "Neden?", "", null]]);
});

test("a place fills only the levels above the list's own", () => {
  expect(read("D\tK\tNeden?", {}, ["A", "Other"])).toEqual([
    ["A", "D", "K", "Neden?", "", null],
  ]);
  expect(read("Alan\tSoru\nB\tNeden?", {}, ["A", "D"])).toEqual([
    ["B", "", "", "Neden?", "", null],
  ]);
});

test("splits at semicolons only when every row has as many", () => {
  expect(read("K;Neden, nasıl?\nL;Kim?", {}, ["A", "D"])).toEqual([
    ["A", "D", "K", "Neden, nasıl?", "", null],
    ["A", "D", "L", "Kim?", "", null],
  ]);
  expect(read("Neden; nasıl?\nKim, ne zaman?")).toEqual([
    ["", "", "", "Neden; nasıl?", "", null],
    ["", "", "", "Kim, ne zaman?", "", null],
  ]);
});

test("reads quoted cells with line breaks, and leaves quotations alone", () => {
  const text = 'A\tD\tK\t"Bir\r\n""iki"""\r\n\r\nA\tD\tK\t"Vatan" ne demek?\r\n';
  expect(read(text).map((row) => row[3])).toEqual([
    'Bir\r\n"iki"',
    '"Vatan" ne demek?',
  ]);
  expect(readTable(text).map(({ row }) => row)).toEqual([1, 3]);
});

test("reports what's wrong with a row", () => {
  const long = "x".repeat(201);
  expect(
    read(`A\tD\tK\t\n\tD\tK\tS\nA\t\tK\tS\n\t\tK\tS\n${long}\t\t\tS\nA\t\t\tS`).map(
      (row) => row[5],
    ),
  ).toEqual([
    "Soru eksik",
    "Alan eksik",
    "Ders eksik",
    "Alan ve ders eksik",
    "Metin çok uzun",
    null,
  ]);
});
