# Slots store picked questions, not a filter

A slot stores the exact list of questions picked for it. The tree and search only help to pick them. We chose this so that admins see everything that can come up, and so that locking an exam really fixes its questions.

## Considered Options

- **A saved filter**, such as "every question in Calculus", resolved at each draw. New questions would join by themselves, but also in exams that are already created and locked, and nobody could tell beforehand what a slot would ask.

## Consequences

- A question added later has to be picked in each draft that should use it.
- Picked questions can still change: an archived one is no longer drawn, and an edit applies to later draws. Archiving is refused when a created exam couldn't fill its slots without the question.
