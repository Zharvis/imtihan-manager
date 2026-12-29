import { z } from "zod";

/** Better Auth's IDs aren't UUIDs. */
export const memberIdSchema = z.object({ id: z.string().min(1).max(100) });
