import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Auth } from "./auth.js";
import type { Database } from "./db/index.js";
import { verification } from "./db/schema.js";

const VALID_FOR_MS = 24 * 60 * 60 * 1000;

/** Drops a user's unused reset links. Only resets keep a user ID as the value. */
export async function revokeResetTokens(db: Database, userId: string) {
  await db.delete(verification).where(eq(verification.value, userId));
}

/**
 * Makes a one-time token for Better Auth's own /reset-password endpoint, and
 * replaces an earlier one. The caller decides who may do this.
 */
export async function createResetToken(auth: Auth, db: Database, userId: string) {
  await revokeResetTokens(db, userId);
  const token = randomBytes(24).toString("base64url");
  const { internalAdapter } = await auth.$context;
  await internalAdapter.createVerificationValue({
    identifier: `reset-password:${token}`,
    value: userId,
    expiresAt: new Date(Date.now() + VALID_FOR_MS),
  });
  return token;
}
