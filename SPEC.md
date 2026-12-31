# Imtihan Manager: spec for the working skeleton

Built on this template: your facility is one organization. The interface is Turkish; code, database and docs are English. Students have no accounts.

## Roles
- **Admins** (owner or admin) manage classes, students, questions, criteria and exams, and see all results.
- **Examiners** (member) run any created exam and see only the attempts they ran. The server enforces this, not just the interface.
- Admins invite people on the Members page as an examiner or an admin, change that role later and remove people. A removed person loses access at once, and the exams they ran stay. Owners can't be changed or removed there.
- An admin can create a one-time link with which a member sets a new password. Not for owners, themselves or people who also belong to another organization; those links come from a server command.
- People sign in with a password or, where the server has it set up, with Google. Joining with Google needs an invitation to that Google address. Someone who has a password connects Google themselves on the Settings page, with the same address.
- Everyone has a Settings page, opened from their initials in the top bar. It holds their name, which members and results show, also for exams already run; the theme (light, dark or the system's, remembered in the browser); and connecting Google.
- The privacy policy and terms of use are public pages, linked from the sign-in pages and the footer.
- Nobody can delete an organization from the app.

## Classes, students and questions
- A student has a first name, last name, student number and one class. A student added without a number gets a generated one of 4 letters and digits that no other student in the organization has. Numbers typed by hand aren't checked for duplicates.
- Students can be added in bulk by pasting rows from a spreadsheet, up to 1000 at a time. A header row names the columns; without one they're read as first name, last name, class and number. The admin can change which column is what, and a column that holds the full name is split at its last word. The class can also be typed or chosen from the existing ones, once for the whole list. A class column puts them in classes, creating missing ones. Students already there are skipped: the same number and name, or without a number in the list the same name in the same class.
- A student who left can be archived: they can't be examined, but their results stay. An admin can also erase a student for good, with all their attempts, scores and notes.
- Questions are sorted into a tree: field > course > topic. A question sits at any one of these, or is uncategorized. The Questions page shows the tree beside the list, and is where fields, courses and topics are added, renamed, moved and deleted. Names are unique within the same parent.
- Questions can be added in bulk by pasting rows from a spreadsheet, up to 1000 at a time. A header row names the columns; without one they're read as field, course, topic, question and model answer, and a list with fewer columns starts further down the tree. The admin can change which column is what, and type one field, course or topic for the whole list or choose an existing one. Only courses and topics below what the list has above them are offered. Missing places are created. A question whose text is already in the same place is skipped. Criteria aren't imported.
- A question set is an ordered list of 2 to 20 connected questions, such as steps about one text. They're always asked together, belong only to their set, and share its place. A title is optional; without one, the first question names the set. In the bank a set is one row, which is searched, moved, archived and deleted as a whole, by the same rules as a question.
- Question sets can be added in bulk on a page of their own, up to 1000 questions at a time. Each row is one set. A switch says whether there are answers: with them, each question's column is followed by its answer's; without them, every column is a question. If a header row names the questions, it decides instead, and columns it doesn't name are left out. The admin can change each column to a question, an answer or unused. Questions keep the order of their columns, and the first answer belongs to the first question. All rows must have the same number of questions, with none missing. Field, course and topic are each left empty, typed or chosen from the existing ones once for the whole list, or taken from a column, as for questions; the other columns are the questions and answers. Missing places are created. A set whose questions are already in the same place in the same order is skipped.
- Once a created exam uses a set, even an archived exam, its questions can't be added, removed or reordered. Their content and the title can still change, for later draws.
- Deleting a field, course or topic also deletes what's below it, but never questions: they move up to the parent, or become uncategorized.
- A question has text, an optional model answer and optional criteria. It has no points of its own. Several can be moved at once.
- Questions, answers and names can be in Arabic. Each text is shown in its own direction, taken from its first letter, while the interface stays left to right.
- Every question has a type, basic or number, which is chosen when it's added and can't change afterwards. This goes for a set's questions too.
- A number question has `{sayı}` in its text, at least once, and a range of whole numbers from 0 to 1,000,000, both ends included. Each student gets a random number from it, the same one wherever the placeholder is, also in the model answer. It's scored like a basic question. Lists show the range in place of the number, like "1–604. sayfayı oku". The range can still change, for later draws. Questions added in bulk are always basic, and in those the placeholder is ordinary text.
- Deleting a question takes it out of drafts. One that a created exam uses is archived instead, so the history stays complete.
- An archived question is no longer drawn. Archiving is refused while a created exam couldn't fill its slots without it, unless that exam is archived. Such an exam can only come back once it has enough questions again.

## Scoring
- Each criterion has a weight, 1 by default. Its share of the question's points is its weight divided by all weights, so criteria always add up to the difference between the slot's maximum and minimum. The editor shows the shares as percentages.
- Three kinds: **yes/no**, **count** (5 of 8 named) and **scale** (0, 25, 50, 75, 100%).
- Example, 4 points: "right number" with weight 1 and "lists the planets" with weight 3 are worth 1 and 3 points. Right number plus 4 of 8 planets = 2.5.
- A slot has a minimum beside its maximum, 0 unless raised. Criteria share the difference between the two, and what they earn is added to the minimum: from 5 to 10 points, a wrong answer earns 5, a half-right one 7.5 and a right one 10. A question without a score stays unscored and never gets the minimum by itself.
- With criteria, points are calculated and can't be overridden. Only the question's final score is rounded, to half points.
- Without criteria, the examiner enters the minimum to the maximum in half-point steps, with a button for each step when they are up to 5 points apart and a slider above that. Either way, a note can be added.

## Exams
- An exam has a title, assigned classes and ordered sections. Each section has ordered slots. A slot has its own minimum and maximum points and a list of questions picked from the bank, of which each student gets one. Slots can be duplicated, and can share questions. Buttons beside each maximum fill in 5, 10, 15, 20 or 25.
- Linked slots are 2 to 20 slots in a row that one question set fills, each with its own minimum and maximum. They're added, moved, duplicated and removed together. Only sets with exactly that many questions can be picked for them.
- A fixed slot asks every student the same heading, such as "Tecvid", written in the exam itself and not in the question bank. It has its own minimum and maximum, but no model answer or criteria. It belongs to the nearest question before it in its section, or to the whole set if that one is linked, and several in a row belong to the same one. At the start of a section it stands alone. The draft shows what each belongs to, which follows from the order.
- **Draft:** editable by admins, not usable yet. **Created:** structure locked and available to examiners.
- A created exam can be archived, which hides it from examiners. Unfinished attempts can still be completed, and results stay.
- Creating is blocked if there is no class or section, a section is empty, a slot has no points, a minimum that isn't below its maximum, no active question or, if it's fixed, no heading, the slots can't all get a question of their own, or a set picked for linked slots is missing or has the wrong length. Fixed slots need no question, so they never count as lacking one. It warns about slots with nothing to spare for a reroll.

## Testing a student
- The examiner picks an exam, and one of its classes if it has several. The main page then offers those students one after another. A student who isn't there can be skipped and waits at the end. Any other student can be started from the class list, which shows who is waiting, unfinished or done. The exception is one whose attempt the examiner left unfinished, which is resumed instead. The browser remembers the exam last used, and the class and skipped students of each. Examiners see only the exams they ran there, so two examiners who share a class don't see each other's.
- Admins also see how many students of each exam have finished it, whoever ran it.
- Students can take the same exam any number of times; mock and real exams aren't distinguished.
- Opening a question draws it, also the first one when the exam starts. A question that is never opened isn't drawn and doesn't count as seen. The draw picks at random from the slot's questions, never repeating within the attempt and never taking the last question another empty slot could use. The selection rule sits in one server function, ready to be replaced by smarter selection.
- Reroll draws another of the slot's questions under the same rule, without a limit. If none are left, the screen says so.
- The number of a number question is drawn with the question and stays the same when the attempt is resumed. The examiner can replace only the number, after being asked if there is a score or note, which are dropped. A number never comes back in the same question of an attempt, and the screen says so when none is left. The rest of a set keeps its scores.
- The examiner sees the model answer, moves freely between questions, and every change is saved. No timer.
- A score or note only counts for the question and number it was given to. If those were replaced in the meantime, such as in another tab, it isn't saved, and the screen says so and shows the current question.
- The same examiner can resume or cancel an unfinished attempt. Finishing requires a score for every slot, 0 included, and locks the attempt. It leads back to the main page and the next student, not to the result, because the student may still see the screen. Only an admin can reopen it, and that is recorded.
- An admin can take over an unfinished attempt, for example when its examiner has left. The admin becomes its examiner, and the change is recorded.

- Opening any linked slot picks a random set, by the same rule, and fills them all in the set's order, starting at the first. A reroll replaces the whole set, and all its scores are dropped, after asking if there are any.
- A fixed slot is scored like a question without criteria, with the question or set it belongs to shown above its heading. Opening it before that question is drawn goes to the question first. It can't be rerolled. Replacing its question, set or number clears its score and note, after asking if there are any.

## Results and learning history
- Results show points and percentage in total and per section, with criteria marks, notes and rerolls. The percentage is always points divided by the maximum. On screen, a question with a minimum above 0 also shows its range; the printout and CSV don't. No grades or pass/fail. The results list downloads as CSV, as filtered, and a single result can be printed.
- Every draw is stored with student, question, exam, time, status (scored, rerolled or cancelled) and points. Rerolled and cancelled draws count as seen but have no points, not 0.
- Each question of a set has its own result and its own row in the history, with the set's name beside it.
- Each draw keeps a copy of the question, criteria and set's name, so later edits don't change old results.
- Fixed slots count in the points of their section and exam, but aren't questions in the student's history.
- A number question's result shows the number used and the ones replaced. The history counts it as one question, whatever the number was, and shows its range.
- A student page lists attempts, and per question the times seen, the average as a percentage and the last points. The average is a percentage because a question can be worth different points in different exams. Examiners see only data from attempts they ran.

## Build order
1. **Data and roles:** tables for classes, students, places, questions, criteria, exams (with classes, sections and slots), attempts and draws, scoped to the organization; a migration; an admin check for routes.
2. **Classes, students and question bank:** API, pages and criteria editor.
3. **Exam builder:** drafts, sections, slots and the "create" checks.
4. **Testing screen:** draw, reroll, score, resume, cancel, finish and reopen. Scoring lives in `src/shared/`, and the server's result is the one saved.
5. **Results and student page.** Then remove the sample Items page, API and table, translate the existing pages, and point `AGENTS.md` at `classes.ts` as the pattern to copy.
6. **Checks:** tests for scoring, draws, history, locking, roles and separation between organizations; one browser test from draft to result; then typecheck, lint, build and all tests.

## Later
Uploading spreadsheet files, smarter question selection, duplicating exams, assigning examiners.
