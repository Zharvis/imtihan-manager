# Exam rules

- A created exam is locked. Points belong to its slots, not to questions, and each draw keeps a copy of the question, criteria and both the minimum and maximum points, so later edits don't change results.
- Points are calculated in `src/shared/scoring.ts`. The client uses it for instant feedback, but only the server's result is saved. Points run from the slot's minimum to its maximum, but stay null until the question is scored; never fill in the minimum. Percentages divide by the maximum.
- Every change to an attempt locks its row first (`lockAttempt`), so concurrent requests can't draw twice or score a finished attempt.
- A replacement that changes a draw in place, like a new number or a cleared fixed slot, raises its `revision`. Each score names the revision it's meant for, and the server refuses another one with `draw_changed`, so a stale page can't score what it doesn't show.
- A created exam that isn't archived must always be able to fill its slots. Whatever takes a question away locks the exams that use it and checks this before it commits (`assertCanFill`). `src/server/withdrawal.ts` does it for archiving and deleting single questions and whole sets.
- A set's questions are rows of `questions` with a `setId`, but no place or archive date of their own. Any query for the bank's single questions must leave them out (`isNull(questions.setId)`).
- Linked slots share a `linkId` and are filled, rerolled and checked as one, with a set as one option (`selectSet`). A set's length is fixed once a created exam uses it. `docs/adr/0002-linked-slots-take-whole-sets.md` says why.
- A fixed slot has a `heading` and no picked questions, and its draws have a null `questionId`. Leave both out of anything about the bank: selection, checks that slots can be filled, and the student's history. `docs/adr/0003-fixed-slots-keep-their-heading-in-the-exam.md` says why.
- A number slot is a number question written in the exam: it has a `numberText` and its own range, which a draft can leave unfinished. Like a fixed slot it takes nothing from the bank, and its draws have a null `questionId`. Unlike one, fixed slots can belong to it. Only its number can be replaced, never the question (`number_slot`).
- An exam's `hasMinimums` and `minimumPercent` say how its slots get their minimums (`slotMinimum` in `src/shared/scoring.ts`). A draft's slots keep the minimums typed in for them, so read those only through `slotMinimum`. Creating the exam writes the result to each slot's `minPoints` (`applyMinimumRule`), so for a created exam read that, not the rule.
- Slots of one attempt with the same `numberText` don't repeat a number, unless their range is too small.
- What a fixed slot belongs to follows from the order and isn't stored (`src/shared/fixed-slots.ts`). Whatever replaces a question, set or number clears its fixed slots in the same transaction (`clearFixedSlots`).
- Rerolled and cancelled draws have null points, never 0.
- A number question's text holds the placeholder `{sayı}`. Questions and draws are stored, copied and sent unfilled, with their range, so show their text and model answer only through `fillNumber` (`src/shared/number-question.ts`). A question's type never changes once saved.
- Replacing a number changes the open draw in place, from the draw's own copied range, because an attempt can draw a question only once.
