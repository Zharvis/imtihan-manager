import { z } from "zod";
import { nameSchema } from "./common.js";

export const categorySchema = z.object({
  name: nameSchema,
  // Scores come in half points, so the maximum has to be reachable.
  maxPoints: z.number().min(0.5).max(1000).multipleOf(0.5),
});
