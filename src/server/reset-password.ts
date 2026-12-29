// Prints a password reset link for any user. For the people the Members page
// can't help: owners, and members of more than one organization.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "./auth.js";
import { db, pool } from "./db/index.js";
import { user } from "./db/schema.js";
import { env } from "./env.js";
import { createResetToken } from "./password-reset.js";

const inputSchema = z.object({ USER_EMAIL: z.email().toLowerCase() });

async function resetPassword() {
  const input = inputSchema.safeParse(process.env);
  if (!input.success) throw new Error(z.prettifyError(input.error));
  const { USER_EMAIL } = input.data;
  const found = await db.query.user.findFirst({
    where: eq(user.email, USER_EMAIL),
  });
  if (!found) throw new Error(`There is no user ${USER_EMAIL}`);
  const token = await createResetToken(auth, db, found.id);
  console.log(`Send this to ${USER_EMAIL}. It works once, for 24 hours:`);
  console.log(new URL(`/reset-password/${token}`, env.BETTER_AUTH_URL).href);
}

try {
  await resetPassword();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
