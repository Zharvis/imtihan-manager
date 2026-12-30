import { expect, test } from "vitest";
import { examQueue, skipStudent } from "../../src/client/lib/exam-queue.js";
import type { AttemptStatus } from "../../src/shared/schemas/attempt.js";

const students = ["a", "b", "c", "d"].map((id) => ({ id }));
const attempt = (
  studentId: string,
  status: AttemptStatus,
  examinerId = "me",
) => ({ studentId, status, examinerId });

const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

test("sorts students into waiting, open and finished", () => {
  const queue = examQueue(
    students,
    [
      attempt("a", "finished"),
      attempt("b", "in_progress"),
      attempt("c", "cancelled"),
    ],
    [],
    "me",
  );
  expect(ids(queue.waiting)).toEqual(["c", "d"]);
  expect(ids(queue.open.map(({ student }) => student))).toEqual(["b"]);
  expect(ids(queue.finished.map(({ student }) => student))).toEqual(["a"]);
  expect(queue.finishedOnce).toBe(1);
});

test("a retake is open, and still counts as finished once", () => {
  const queue = examQueue(
    students,
    [attempt("a", "in_progress"), attempt("a", "finished")],
    [],
    "me",
  );
  expect(queue.open).toHaveLength(1);
  expect(queue.finished).toHaveLength(0);
  expect(queue.finishedOnce).toBe(1);
});

test("offers the user's own open attempt before another examiner's", () => {
  const { open } = examQueue(
    students,
    [attempt("a", "in_progress", "other"), attempt("a", "in_progress")],
    [],
    "me",
  );
  expect(open.map(({ attempt }) => attempt.examinerId)).toEqual(["me"]);
});

test("lists every attempt the user can resume", () => {
  const { open } = examQueue(
    students,
    [attempt("a", "in_progress"), attempt("a", "in_progress")],
    [],
    "me",
  );
  expect(open).toHaveLength(2);
});

test("skipping goes round, and nobody drops out", () => {
  let skipped: string[] = [];
  const waiting = () => ids(examQueue(students, [], skipped, "me").waiting);
  skipped = skipStudent(skipped, "a");
  expect(waiting()).toEqual(["b", "c", "d", "a"]);
  for (const id of ["b", "c", "d"]) skipped = skipStudent(skipped, id);
  expect(waiting()).toEqual(["a", "b", "c", "d"]);
  skipped = skipStudent(skipped, "a");
  expect(waiting()).toEqual(["b", "c", "d", "a"]);
});
