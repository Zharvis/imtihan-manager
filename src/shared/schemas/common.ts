import { z } from "zod";

export const idSchema = z.object({ id: z.uuid() });

export const nameSchema = z.string().trim().min(1).max(200);

/** Trims, and stores blank text as null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

export const archiveSchema = z.object({ archived: z.boolean() });

/** For lists, which leave archived rows out unless asked for them. */
export const archivedFilter = z.enum(["true", "false"]).default("false");
