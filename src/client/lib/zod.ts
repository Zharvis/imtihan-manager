import { z } from "zod";

// Zod speeds up parsing with eval, which the content security policy blocks. It
// copes, but the browser logs a violation. Import this before any schema.
z.config({ jitless: true });
