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

export async function addQuestions(
  admin: Client,
  categoryId: string,
  questions: Partial<QuestionInput>[],
) {
  const ids: string[] = [];
  for (const [index, question] of questions.entries()) {
    const { id } = await admin("POST", "/questions", {
      categoryId,
      text: `Question ${index + 1}`,
      ...question,
    });
    ids.push(id);
  }
  return ids;
}

/** A created exam with one class, one student and a slot for each category given. */
export async function createExam(
  admin: Client,
  slots: { maxPoints: number; questions: Partial<QuestionInput>[] }[],
) {
  const { id: classId } = await admin("POST", "/classes", { name: "9-A" });
  const { id: studentId } = await admin("POST", "/students", {
    firstName: "Ayşe",
    lastName: "Yılmaz",
    classId,
  });
  const categoryIds: string[] = [];
  const questionIds: string[][] = [];
  for (const [index, slot] of slots.entries()) {
    const { id } = await admin("POST", "/categories", {
      name: `Category ${index + 1}`,
      maxPoints: slot.maxPoints,
    });
    categoryIds.push(id);
    questionIds.push(await addQuestions(admin, id, slot.questions));
  }
  const { id: examId } = await admin("POST", "/exams", { title: "Oral" });
  await admin("PUT", `/exams/${examId}`, {
    title: "Oral",
    classIds: [classId],
    sections: [
      {
        title: "Part 1",
        slots: categoryIds.map((categoryId) => ({ categoryId })),
      },
    ],
  });
  await admin("POST", `/exams/${examId}/create`, undefined, 200);
  return { classId, studentId, categoryIds, questionIds, examId };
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
