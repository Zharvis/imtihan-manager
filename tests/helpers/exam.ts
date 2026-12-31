import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import type { QuestionInput } from "../../src/shared/schemas/question.js";
import type { TestApp } from "./test-db.js";

/** Requests as one user, with the expected status checked. */
export function createClient(app: TestApp, cookie: string) {
  return async function call<T = any>(
    method: string,
    path: string,
    body?: unknown,
    status = method === "POST" ? 201 : 200,
  ): Promise<T> {
    const res = await app.request(method, `/api${path}`, { cookie, body });
    const text = await res.text();
    expect(res.status, `${method} ${path}: ${text}`).toBe(status);
    return JSON.parse(text) as T;
  };
}

export type Client = ReturnType<typeof createClient>;

/** The input for a number question. */
export const numberQuestion = (
  minNumber: number,
  maxNumber: number,
  text = "Read page {sayı}",
) => ({ type: "number" as const, text, minNumber, maxNumber });

export async function addQuestions(
  admin: Client,
  placeId: string | null,
  questions: Partial<QuestionInput>[],
) {
  const ids: string[] = [];
  for (const [index, question] of questions.entries()) {
    const { id } = await admin("POST", "/questions", {
      placeId,
      text: `Question ${index + 1}`,
      ...question,
    });
    ids.push(id);
  }
  return ids;
}

/** A created exam with one class, one student and a slot for each entry given. */
export async function createExam(
  admin: Client,
  slots: {
    minPoints?: number;
    maxPoints: number;
    questions: Partial<QuestionInput>[];
  }[],
) {
  const { id: classId } = await admin("POST", "/classes", { name: "9-A" });
  const { id: studentId } = await admin("POST", "/students", {
    firstName: "Ayşe",
    lastName: "Yılmaz",
    classId,
  });
  const placeIds: string[] = [];
  const questionIds: string[][] = [];
  for (const slot of slots) {
    const { id } = await admin("POST", "/places", {
      name: `Field ${randomUUID()}`,
      parentId: null,
    });
    placeIds.push(id);
    questionIds.push(await addQuestions(admin, id, slot.questions));
  }
  const { id: examId } = await admin("POST", "/exams", { title: "Oral" });
  await admin("PUT", `/exams/${examId}`, {
    title: "Oral",
    classIds: [classId],
    sections: [
      {
        title: "Part 1",
        slots: slots.map(({ minPoints = 0, maxPoints }, index) => ({
          minPoints,
          maxPoints,
          questionIds: questionIds[index],
        })),
      },
    ],
  });
  await admin("POST", `/exams/${examId}/create`, undefined, 200);
  return { classId, studentId, placeIds, questionIds, examId };
}

interface Points {
  minPoints: number;
  maxPoints: number | null;
}

/** The points of linked slots that each start at 0. */
export const upTo = (...maximums: (number | null)[]): Points[] =>
  maximums.map((maxPoints) => ({ minPoints: 0, maxPoints }));

type SlotInput =
  | (Points & { questionIds: string[] })
  | { linkedPoints: Points[]; setIds: string[] }
  | (Points & { heading: string })
  | (Points & { numberText: string; minNumber: number; maxNumber: number });

/** A created exam with one class, one student and one section of these slots. */
export async function createExamWithSets(admin: Client, slots: SlotInput[]) {
  const { id: classId } = await admin("POST", "/classes", { name: "9-A" });
  const { id: studentId } = await admin("POST", "/students", {
    firstName: "Ayşe",
    lastName: "Yılmaz",
    classId,
  });
  const { id: examId } = await admin("POST", "/exams", { title: "Oral" });
  await admin("PUT", `/exams/${examId}`, {
    title: "Oral",
    classIds: [classId],
    sections: [{ title: "Part 1", slots }],
  });
  await admin("POST", `/exams/${examId}/create`, undefined, 200);
  return { classId, studentId, examId: examId as string };
}

export async function startAttempt(
  examiner: Client,
  exam: { examId: string; studentId: string },
) {
  const { id } = await examiner("POST", "/attempts", {
    examId: exam.examId,
    studentId: exam.studentId,
  });
  const attempt = await examiner("GET", `/attempts/${id}`);
  const slotIds: string[] = attempt.sections.flatMap(
    (section: { slots: { id: string }[] }) =>
      section.slots.map((slot) => slot.id),
  );
  return { id: id as string, slotIds };
}
