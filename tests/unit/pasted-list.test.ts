import { expect, test } from "vitest";
import { readList } from "../../src/client/lib/pasted-list.js";
import { questionList } from "../../src/client/lib/question-rows.js";
import { studentList } from "../../src/client/lib/student-rows.js";
import { MAX_BULK_STUDENTS } from "../../src/shared/schemas/student.js";

const students = studentList([], { needsClass: false });

test("a list is ready with rows, no problems and the saved names loaded", () => {
  expect(readList("", {}, students)).toMatchObject({
    columns: [],
    isReadable: false,
    isReady: false,
  });
  expect(readList("Ali,Kaya", {}, students).isReady).toBe(true);
  expect(readList("Ali,Kaya\nEfe", {}, students)).toMatchObject({
    problems: [{ row: 2, problem: "Soyad eksik" }],
    isReadable: true,
    isReady: false,
  });
  const loading = { isReadable: true, isReady: false };
  expect(readList("Neden?", {}, questionList(undefined))).toMatchObject(loading);
  expect(
    readList("Ali,Kaya", {}, studentList(undefined, { needsClass: false })),
  ).toMatchObject(loading);
});

test("a list can hold only so many rows", () => {
  const list = (rows: number) =>
    readList(Array(rows).fill("Ali,Kaya").join("\n"), {}, students);
  expect(list(MAX_BULK_STUDENTS).isReady).toBe(true);
  expect(list(MAX_BULK_STUDENTS + 1)).toMatchObject({
    tooMany: true,
    isReadable: false,
    isReady: false,
  });
});

test("the admin's choice of a header wins over the guess", () => {
  const read = (hasHeader?: boolean | null) => {
    const list = readList("Ad,Soyad\nAli,Kaya", { hasHeader }, students);
    return [list.hasHeader, list.rows.length];
  };
  expect(read()).toEqual([true, 1]);
  expect(read(null)).toEqual([true, 1]);
  expect(read(false)).toEqual([false, 2]);
});

test("a column chosen for an earlier list is ignored when this one lacks it", () => {
  const sources = { lastName: { column: 3 }, className: null };
  const read = (text: string) => readList(text, { sources }, students).sources;
  expect(read("Ali,x,y,Kaya").lastName).toEqual({ column: 3 });
  expect(read("Ali,Kaya,9-A")).toMatchObject({
    lastName: { column: 1 },
    className: null,
  });
});
