import { z } from "zod";
import { nameSchema } from "./common.js";

export const classSchema = z.object({ name: nameSchema });
