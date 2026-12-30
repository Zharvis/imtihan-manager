# Linked slots have a fixed length and take only whole sets

A question set fills several slots at once. The admin adds linked slots of a chosen length to a section, and only sets with exactly that many questions can be picked for them. We chose this because a created exam's slots and points are locked before anything is drawn, so every student has to get the same number of questions for the same points.

## Considered Options

- **Sets of any length**, leaving slots empty or cutting the set short. Students' totals or questions would differ within one exam.
- **Sets and single questions competing for the same slots.** Whether every slot can be filled would then depend on which was drawn first, and one slot's draw could take away its neighbours' questions.

## Consequences

- Once a created exam uses a set, its questions can't be added, removed or reordered, even while that exam is archived. Their content can still be edited.
- In a draft, a set that no longer fits stays visible and blocks creating the exam.
- Checking whether an exam can fill its slots counts a set as one option for all its linked slots.
