import { z } from "zod";
import { nameSchema } from "./common.js";

/** From the top of the tree down. Each level's parent is on the one before. */
export const PLACE_LEVELS = ["field", "course", "topic"] as const;
export type PlaceLevel = (typeof PLACE_LEVELS)[number];

/** The parent decides the level: none makes a field. */
export const placeSchema = z.object({
  name: nameSchema,
  parentId: z.uuid().nullable(),
});
export type PlaceInput = z.input<typeof placeSchema>;
