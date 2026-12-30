import { useState } from "react";

interface ExamState {
  /** The class to test, or null for all of the exam's classes. */
  classId: string | null;
  /** Students, in the order they were skipped. */
  skipped: string[];
}

interface ExamChoice {
  /** The exam last used. */
  examId: string | null;
  exams: Record<string, ExamState>;
}

const NONE: ExamChoice = { examId: null, exams: {} };
const UNTOUCHED: ExamState = { classId: null, skipped: [] };

function read(key: string): ExamChoice {
  try {
    const { examId, exams } = JSON.parse(localStorage.getItem(key)!);
    if (typeof examId !== "string" || typeof exams !== "object" || !exams) {
      return NONE;
    }
    return { examId, exams };
  } catch {
    return NONE;
  }
}

/**
 * The exam last used on this device, so it isn't picked for each student. Each
 * exam keeps its own class and skipped students.
 */
export function useExamChoice(organizationId: string, userId: string) {
  const key = `exam-choice:${organizationId}:${userId}`;
  const [choice, setChoice] = useState(() => read(key));
  const stateOf = (examId: string) => choice.exams[examId] ?? UNTOUCHED;

  /** Makes this exam the one last used, with any changes to its state. */
  function remember(examId: string, changes: Partial<ExamState> = {}) {
    const next = {
      examId,
      exams: { ...choice.exams, [examId]: { ...stateOf(examId), ...changes } },
    };
    setChoice(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage is blocked, so it lasts until the page is left.
    }
  }

  return { examId: choice.examId, stateOf, remember };
}
