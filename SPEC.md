# Oral exam app: spec for the working skeleton

Built on this template: your facility is one organization. The interface is Turkish; code, database and docs are English. Students have no accounts.

## Roles
- **Admins** (owner or admin) manage classes, students, categories, questions, criteria and exams, and see all results.
- **Examiners** (member) run any created exam and see only the attempts they ran. The server enforces this, not just the interface.
- Admins invite people on the Members page as an examiner or an admin, change that role later and remove people. A removed person loses access at once, and the exams they ran stay. Owners can't be changed or removed there.
- An admin can create a one-time link with which a member sets a new password. Not for owners, themselves or people who also belong to another organization; those links come from a server command.
- Nobody can delete an organization from the app.

## Classes, students and questions
- A student has a first name, last name, student number and one class. A student added without a number gets a generated one of 4 letters and digits that no other student in the organization has. Numbers typed by hand aren't checked for duplicates.
- Students can be added in bulk by pasting rows from a spreadsheet, up to 1000 at a time. The columns are first name, last name, class and number, unless a header row says otherwise. A class column puts them in classes, creating missing ones. Students already there are skipped: the same number and name, or without a number in the list the same name in the same class.
- A student who left can be archived: they can't be examined, but their results stay. An admin can also erase a student for good, with all their attempts, scores and notes.
- A category has a name and one maximum score shared by all its questions, so every student's exam has the same total.
- A question has a category, text, optional model answer and optional criteria. Used questions are archived, not deleted, so the history stays complete.

## Scoring
- Each criterion has a weight, 1 by default. Its share of the question's points is its weight divided by all weights, so criteria always add up to the maximum. The editor shows the resulting points.
- Three kinds: **yes/no**, **count** (5 of 8 named) and **scale** (0, 25, 50, 75, 100%).
- Example, 4 points: "right number" with weight 1 and "lists the planets" with weight 3 are worth 1 and 3 points. Right number plus 4 of 8 planets = 2.5.
- With criteria, points are calculated and can't be overridden. Only the question's final score is rounded, to half points.
- Without criteria, the examiner enters 0 to the maximum in half-point steps. Either way, a note can be added.

## Exams
- An exam has a title, assigned classes and ordered sections. Each section has ordered slots, and each slot has a category.
- **Draft:** editable by admins, not usable yet. **Created:** structure locked and available to examiners.
- A created exam can be archived, which hides it from examiners. Unfinished attempts can still be completed, and results stay.
- Creating is blocked if there is no class or section, a section is empty, a slot has no category, or a category has too few active questions for its slots. It warns if none are left over for rerolls.

## Testing a student
- The examiner picks an exam and a student from its classes. Students can take the same exam any number of times; mock and real exams aren't distinguished.
- "Draw question" picks at random from the slot's category, never repeating within the attempt. The selection rule sits in one server function, ready to be replaced by smarter selection.
- Reroll draws another question from the same category, without a limit. If none are left, the screen says so.
- The examiner sees the model answer, moves freely between questions, and every change is saved. No timer.
- The same examiner can resume or cancel an unfinished attempt. Finishing requires a score for every slot, 0 included, and locks the attempt. Only an admin can reopen it, and that is recorded.
- An admin can take over an unfinished attempt, for example when its examiner has left. The admin becomes its examiner, and the change is recorded.

## Results and learning history
- Results show points and percentage in total and per section, with criteria marks, notes and rerolls. No grades or pass/fail. The results list downloads as CSV, as filtered, and a single result can be printed.
- Every draw is stored with student, question, exam, time, status (scored, rerolled or cancelled) and points. Rerolled and cancelled draws count as seen but have no points, not 0.
- Each draw keeps a copy of the question and criteria, so later edits don't change old results.
- A student page lists attempts, and per question the times seen, average points and last points. Examiners see only data from attempts they ran.

## Build order
1. **Data and roles:** tables for classes, students, categories, questions, criteria, exams (with classes, sections and slots), attempts and draws, scoped to the organization; a migration; an admin check for routes.
2. **Classes, students and question bank:** API, pages and criteria editor.
3. **Exam builder:** drafts, sections, slots and the "create" checks.
4. **Testing screen:** draw, reroll, score, resume, cancel, finish and reopen. Scoring lives in `src/shared/`, and the server's result is the one saved.
5. **Results and student page.** Then remove the sample Items page, API and table, translate the existing pages, and point `AGENTS.md` at `classes.ts` as the pattern to copy.
6. **Checks:** tests for scoring, draws, history, locking, roles and separation between organizations; one browser test from draft to result; then typecheck, lint, build and all tests.

## Later
Uploading spreadsheet files, smarter question selection, duplicating exams, assigning examiners.
