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
