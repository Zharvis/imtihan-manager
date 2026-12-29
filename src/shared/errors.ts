/** Sent as `{ error: code }`. The client turns each code into Turkish text. */
export const ERROR_CODES = [
  "not_found",
  "admin_only",
  "in_use",
  "invalid_reference",
  "exam_locked",
  "exam_not_ready",
  "exam_not_available",
  "exam_cannot_fill",
  "question_needed",
  "place_name_taken",
  "student_not_in_exam",
  "student_archived",
  "not_your_attempt",
  "attempt_closed",
  "attempt_not_finished",
  "attempt_incomplete",
  "already_drawn",
  "draw_closed",
  "no_questions_left",
  "invalid_score",
  "reset_not_allowed",
  "member_elsewhere",
  "internal",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
