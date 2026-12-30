import { z } from "zod";
import { authErrorMessage } from "./messages.ts";

/** Search params of a page that Google sign-in can come back to. */
export const authErrorSearch = z.object({
  error: z.string().optional().catch(undefined),
});

export function authErrorFromSearch(code: string | undefined) {
  return code === undefined ? null : new Error(authErrorMessage(code));
}
