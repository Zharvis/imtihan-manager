import { expect, test } from "vitest";
import { readList } from "../../src/client/lib/pasted-list.js";
import {
  findNewPlaces,
  questionList,
  type Sources,
} from "../../src/client/lib/question-rows.js";

/** Reads a list for the place at `path`. */
function read(text: string, sources: Partial<Sources> = {}, path: string[] = []) {
  const places = path.map((name, depth) => ({
    id: String(depth),
    parentId: depth > 0 ? String(depth - 1) : null,
    name,
  }));
  const kind = questionList(places, places.at(-1)?.id);
  return readList(text, { sources }, kind).rows.map((row) => [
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
  expect(
    readList(text, {}, questionList([])).rows.map(({ row }) => row),
  ).toEqual([1, 3]);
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

test("offers the saved places below what the rows have, and drops others", () => {
  const places = [
    { id: "f1", parentId: null, name: "Fizik" },
    { id: "f2", parentId: null, name: "Kimya" },
    { id: "c1", parentId: "f1", name: "Optik" },
    { id: "c2", parentId: "f2", name: "Asitler" },
    { id: "t1", parentId: "c1", name: "Ayna" },
  ];
  const none = { text: { column: 0 }, modelAnswer: null, field: null, course: null, topic: null };
  const optik = { value: "Optik", saved: true };
  function match(text: string, chosen: Partial<Sources>) {
    const choices = { sources: { ...none, ...chosen } };
    const { sources, saved } = readList(text, choices, questionList(places));
    return { sources, saved };
  }

  expect(match("S", {}).saved).toEqual({
    field: ["Fizik", "Kimya"],
    course: [],
    topic: [],
  });
  expect(match("S", { field: { value: " fizik" }, course: optik })).toEqual({
    sources: { ...none, field: { value: " fizik" }, course: optik },
    saved: { field: ["Fizik", "Kimya"], course: ["Optik"], topic: ["Ayna"] },
  });
  expect(
    match("Fizik\tS\nKimya\tS", { field: { column: 0 } }).saved.course,
  ).toEqual(["Optik", "Asitler"]);
  expect(
    match("S", { field: { value: "Kimya", saved: true }, course: optik })
      .sources.course,
  ).toBeNull();
  // A typed name can be new.
  expect(
    match("S", { field: { value: "Kimya" }, course: { value: "Optik" } })
      .sources.course,
  ).toEqual({ value: "Optik" });
});

test("names the places that usable rows would create", () => {
  const places = [{ id: "f1", parentId: null, name: "Fizik" }];
  const { rows } = readList(
    "fizik\tOptik\tAyna\tS\nKimya\tAsitler\tpH\t",
    {},
    questionList(places),
  );
  expect(rows[1]!.problem).toBe("Soru eksik");
  expect(findNewPlaces(rows, places)).toEqual([
    ["fizik", "Optik"],
    ["fizik", "Optik", "Ayna"],
  ]);
});
