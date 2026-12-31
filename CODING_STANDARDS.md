# Coding standards

For reviewing a change. `AGENTS.md` and `DESIGN.md` hold the rules; `pnpm check` enforces the mechanical ones. This lists what takes judgement.

- **`DESIGN.md` matches the app.** For every changed value, variant or pattern, find the lines that describe it, and report each one that is now wrong or missing. Do the same for `docs/agents/design-tokens.md` and the comments in `src/client/styles.css`.
- **One look, one place.** A size or style repeated at several uses of a wrapper belongs in the wrapper.
- **Names stay readable in Arabic.** Lint finds a name without `<bdi>` only if it's called `name`, `title` or `…Name`. Look for the others, such as `nameOf(student)` or a question's text inside a sentence.
- **A test holds on its own data.** Text it looks for must match one element for every random draw, and it waits for the state it needs instead of a fixed time.
