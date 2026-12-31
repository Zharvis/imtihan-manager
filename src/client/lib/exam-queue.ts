import type { AttemptStatus } from "../../shared/schemas/attempt.ts";

export interface ExamAttempt {
  studentId: string;
  status: AttemptStatus;
  examinerId: string;
}

/**
 * Sorts an exam's students by what is left to do. The first one waiting is
 * next. Skipped students wait at the end, in the order they were skipped.
 * Attempts come newest first, as the server sends them.
 */
export function examQueue<
  TStudent extends { id: string },
  TAttempt extends ExamAttempt,
>(
  students: TStudent[],
  attempts: TAttempt[],
  skipped: string[],
  userId: string,
) {
  const waiting: TStudent[] = [];
  const open: { student: TStudent; attempt: TAttempt }[] = [];
  const finished: { student: TStudent; attempt: TAttempt }[] = [];
  let finishedOnce = 0;

  for (const student of students) {
    const own = attempts.filter(({ studentId }) => studentId === student.id);
    const running = own.filter(({ status }) => status === "in_progress");
    const done = own.find(({ status }) => status === "finished");
    // Every one the user can resume, or else another examiner's.
    const mine = running.filter(({ examinerId }) => examinerId === userId);
    const current = mine.length > 0 ? mine : running.slice(0, 1);
    if (done) finishedOnce += 1;
    if (current.length > 0) {
      open.push(...current.map((attempt) => ({ student, attempt })));
    } else if (done) finished.push({ student, attempt: done });
    else waiting.push(student);
  }

  // 0 for a student who wasn't skipped, so they keep their order at the front.
  const place = ({ id }: TStudent) => skipped.indexOf(id) + 1;
  waiting.sort((a, b) => place(a) - place(b));
  return { waiting, open, finished, finishedOnce };
}

/** Moves a student behind everyone else who is waiting. */
export const skipStudent = (skipped: string[], studentId: string) => [
  ...skipped.filter((id) => id !== studentId),
  studentId,
];
