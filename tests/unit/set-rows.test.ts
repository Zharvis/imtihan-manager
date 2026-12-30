import { expect, test } from "vitest";
import {
  guessPlaceSources,
  looksLikeHeader,
  readTable,
  type PlaceSources,
} from "../../src/client/lib/question-rows.js";
import { readSets } from "../../src/client/lib/set-rows.js";

const nowhere = { field: "", course: "", topic: "" };

function read(text: string, withAnswers: boolean, chosen?: PlaceSources) {
  const table = readTable(text);
  const hasHeader = looksLikeHeader(table);
  const sources = chosen ?? guessPlaceSources(table, hasHeader);
  return readSets(table, { withAnswers, hasHeader, sources });
}

test("reads each row as a set, with answers beside their questions", () => {
  expect(read("Q1\tA1\tQ2\tA2\t\nQ3\tA3\tQ4\tA4", true)).toEqual({
    length: 2,
    problem: null,
    rows: [
      {
        row: 1,
        ...nowhere,
        problem: null,
        questions: [
          { text: "Q1", modelAnswer: "A1" },
          { text: "Q2", modelAnswer: "A2" },
        ],
      },
      {
        row: 2,
        ...nowhere,
        problem: null,
        questions: [
          { text: "Q3", modelAnswer: "A3" },
          { text: "Q4", modelAnswer: "A4" },
        ],
      },
    ],
  });
});

test("without answers, every column is a question", () => {
  const { length, rows } = read("Q1\tQ2\tQ3", false);
  expect(length).toBe(3);
  expect(rows[0]!.questions).toEqual([
    { text: "Q1", modelAnswer: "" },
    { text: "Q2", modelAnswer: "" },
    { text: "Q3", modelAnswer: "" },
  ]);
});

test("skips a header row, and keeps the spreadsheet's row numbers", () => {
  const { rows } = read("1. soru\t1. cevap\t2. soru\t2. cevap\nQ1\tA1\tQ2\tA2", true);
  expect(rows.map(({ row }) => row)).toEqual([2]);
});

test("names what a row is missing", () => {
  const problems = (text: string, withAnswers: boolean) =>
    read(text, withAnswers).rows.map(({ problem }) => problem);
  expect(problems("Q1\tQ2\tQ3\nQ1\tQ2\nQ1\t\tQ3", false)).toEqual([
    null,
    "3. soru eksik",
    "2. soru eksik",
  ]);
  expect(problems("Q1\tA1\tQ2\tA2\nQ1\t\tQ2\tA2", true)).toEqual([
    null,
    "1. cevap eksik",
  ]);
  expect(problems(`${"x".repeat(5001)}\tQ2`, false)).toEqual([
    "1. soru çok uzun",
  ]);
});

test("refuses columns that can't make a set", () => {
  expect(read("Q1\tA1\tQ2", true).problem).toContain("3 sütun");
  expect(read("Q1\tA1", true).problem).toContain("en az 2 soru");
  expect(read(Array(21).fill("Q").join("\t"), false).problem).toContain(
    "en çok 20 soru",
  );
  expect(read("", true)).toEqual({ length: 0, rows: [], problem: null });
});

test("leaves the columns of places out of the questions", () => {
  const chosen = read("Q1\tDin\tQ2", false, {
    field: { column: 1 },
    course: { value: " Kur'an " },
    topic: null,
  });
  expect(chosen.length).toBe(2);
  expect(chosen.rows[0]).toMatchObject({
    field: "Din",
    course: "Kur'an",
    topic: "",
    questions: [{ text: "Q1" }, { text: "Q2" }],
  });
  const named = read("Alan\t1. soru\t2. soru\nDin\tQ1\tQ2", false);
  expect(named.length).toBe(2);
  expect(named.rows[0]!.field).toBe("Din");
});

test("a place needs the ones above it", () => {
  const problem = (sources: Partial<PlaceSources>) =>
    read("Q1\tQ2", false, { field: null, course: null, topic: null, ...sources })
      .rows[0]!.problem;
  expect(problem({ course: { value: "x" } })).toBe("Alan eksik");
  expect(problem({ topic: { value: "x" } })).toBe("Alan ve ders eksik");
  expect(problem({ field: { value: "x".repeat(201) } })).toContain("çok uzun");
});
