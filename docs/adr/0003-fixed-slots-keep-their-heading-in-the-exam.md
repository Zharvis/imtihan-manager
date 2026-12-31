# Fixed slots keep their heading in the exam

A fixed slot asks every student the same heading, such as "Tecvid", about the question or set before it. The heading is stored on the slot itself, and its draws refer to no question. We chose this because such a heading is part of how one exam is scored, not something to draw from the bank.

## Considered Options

- **A bank question picked as a slot's only option**, which works without any of this. Every heading would clutter the bank and the student's history, and replacing the question before it would leave a score that refers to a discarded one.
- **Storing which slot a fixed slot belongs to.** The order already says it, and a stored link could contradict the order after a move.

## Consequences

- A draw can be without a question. Whatever reads the questions of draws, like the student's history, has to leave those out.
- A fixed slot always belongs to what comes before it in its section. A heading that should stand alone has to come first.
- Replacing a question, a set or a number clears the fixed slots that belong to it.
- **Number slots** work the same way since migration 0011: a simple number question, such as "Read page {sayı}", is written in the exam with its range and stays out of the bank and the history. It is a question of its own, so it belongs to nothing, and fixed slots can belong to it.
- Fixed slots have no model answer or criteria, and changing a heading in one exam changes no other.
