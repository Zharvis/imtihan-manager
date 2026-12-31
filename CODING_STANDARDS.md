# Coding standards

For reviewing a change. `AGENTS.md` and `DESIGN.md` hold the rules; `pnpm check` enforces the mechanical ones. This lists what takes judgement.

- **`DESIGN.md` matches the app.** For every changed value, variant or pattern, find the lines that describe it, and report each one that is now wrong or missing. Do the same for the comments in `src/client/styles.css` and the file list in `AGENTS.md`.
- **One look, one place.** A size or style repeated at several uses of a wrapper belongs in the wrapper.
- **Names stay readable in Arabic.** Lint finds a plain name without `<bdi>`, but not one built in code, such as `nameOf(student)` inside a sentence.
- **A test holds on its own data.** Text it looks for must match one element for every random draw, and it waits for the state it needs instead of a fixed time.
