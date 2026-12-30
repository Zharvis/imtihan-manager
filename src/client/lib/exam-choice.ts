import { useState } from "react";

interface ExamChoice {
  examId: string | null;
  /** Students of that exam, in the order they were skipped. */
  skipped: string[];
}

const NONE: ExamChoice = { examId: null, skipped: [] };

function read(key: string): ExamChoice {
  try {
    const { examId, skipped } = JSON.parse(localStorage.getItem(key)!);
    if (typeof examId !== "string" || !Array.isArray(skipped)) return NONE;
    return { examId, skipped };
  } catch {
    return NONE;
  }
}

/** The exam last used on this device, so it isn't picked for each student. */
export function useExamChoice(organizationId: string, userId: string) {
  const key = `exam-choice:${organizationId}:${userId}`;
  const [choice, setChoice] = useState(() => read(key));

  function save(next: ExamChoice) {
    setChoice(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage is blocked, so it lasts until the page is left.
    }
  }

  return [choice, save] as const;
}
