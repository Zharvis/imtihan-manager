# Product

<!-- impeccable:product-schema 1 -->

Who the app is for and what future work must protect. `GLOSSARY.md` defines the terms and `DESIGN.md` says how it looks.

## Platform

web

## Users

Schools for Islamic education in Germany whose staff work in Turkish. Each school is one organization.

- **Examiners** test one student at a time, face to face. They listen, read the question and model answer, and score at once. They use a laptop or desktop, a tablet or a phone, so the exam screen must work fully on all three.
- **Admins** prepare: they manage classes, students, the question bank and exams, invite people and see all results. They can also examine.

Students have no accounts, but they're in the room and may see the screen.

## Product Purpose

Teachers prepare oral exams from a question bank, draw random questions for each student, score the answers and keep the results. It succeeds when an exam is fair to every student, scoring doesn't distract the examiner from listening, and each new exam takes less preparation than the last.

## Positioning

Compared with paper lists or a spreadsheet, three things matter most:

1. **Fair, random draws.** Each student gets random questions from a prepared bank, without repeats within an attempt.
2. **Fast scoring in the room.** The examiner listens, reads and scores at once, and every change is saved.
3. **Less preparation.** Teachers reuse one shared question bank instead of starting each exam from scratch.

The learning history supports these; it isn't the main reason to use the app.

## Operating Context

- An admin fills the bank, often by pasting rows from a spreadsheet, builds a draft exam and creates it, which locks its structure.
- An examiner picks an exam and, if it has several, a class. The app offers its students one after another. The examiner opens each question, scores it, adds a note if needed and finishes the attempt. Unfinished attempts can be resumed.
- Results are read on screen, printed one at a time or downloaded as CSV.
- Questions include recitation, such as reading a random page aloud, and headings like "Tecvid" scored alongside it.
- People join by invitation only. Admins send the links themselves, because the app sends no email.

## Capabilities and Constraints

- The interface is Turkish and left to right. Questions, answers and names can be in Arabic, each shown in its own direction.
- Use the terms in `GLOSSARY.md`, with their Turkish names in the interface.
- Results are points and percentages. There are no grades and no pass or fail.
- Data about students is personal, and many may be minors. Schools are strictly separated, examiners see only the attempts they ran, and an admin can delete results or erase a student for good.
- It's an installable web app, but testing a student needs a connection to the server.

## Brand Commitments

The name is Imtihan Manager, or "Imtihan" as the installed app's short name. The icons are in `public/`.

## Evidence on Hand

- As of 2026-12-30 no school uses it yet. A first pilot at one facility is planned to start on 2026-12-31.
- `pnpm db:seed` fills a sample school. Its data is made up and isn't evidence.
- There are no testimonials, usage figures or case studies. Don't invent any.

## Product Principles

1. **The student comes first.** While testing, the app takes as little of the examiner's attention as possible, on every device.
2. **Fair and traceable.** Draws are random without repeats, scoring follows the same criteria, and later edits never change old results.
3. **Prepare once, reuse.** The question bank, question sets, bulk imports and copying an old exam save work with every exam.

## Accessibility & Inclusion

The target is WCAG 2.2 AA. `DESIGN.md` holds the contrast, focus and motion rules. The app hasn't been audited against the standard yet.
