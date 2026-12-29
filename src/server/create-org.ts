// Creates an organization and its owner. Sign-up needs an invitation, so this is
// how the first user gets in. OWNER_PASSWORD is only needed for a new user.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { createAuth } from "./auth.js";
import { db, pool } from "./db/index.js";
import { user } from "./db/schema.js";
import { revokeResetTokens } from "./password-reset.js";

const inputSchema = z.object({
  ORG_NAME: z.string().trim().min(1),
  ORG_SLUG: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, digits and dashes"),
  OWNER_EMAIL: z.email().toLowerCase(),
  OWNER_NAME: z.string().trim().min(1).optional(),
  OWNER_PASSWORD: z.string().min(8).optional(),
});

async function createOrg() {
  const input = inputSchema.safeParse(process.env);
  if (!input.success) throw new Error(z.prettifyError(input.error));
  const { ORG_NAME, ORG_SLUG, OWNER_EMAIL, OWNER_NAME, OWNER_PASSWORD } =
    input.data;
  const auth = createAuth(db, { allowUninvitedSignUp: true });

  let owner: { id: string } | undefined = await db.query.user.findFirst({
    where: eq(user.email, OWNER_EMAIL),
  });
  if (!owner) {
    if (!OWNER_PASSWORD) {
      throw new Error(`${OWNER_EMAIL} is a new user, so set OWNER_PASSWORD`);
    }
    const signUp = await auth.api.signUpEmail({
      body: {
        email: OWNER_EMAIL,
        name: OWNER_NAME ?? OWNER_EMAIL,
        password: OWNER_PASSWORD,
      },
    });
    owner = signUp.user;
  }

  await auth.api.createOrganization({
    body: { name: ORG_NAME, slug: ORG_SLUG, userId: owner.id },
  });
  // One made by an admin of another organization must not open this one.
  await revokeResetTokens(db, owner.id);
  console.log(`Created ${ORG_NAME} (${ORG_SLUG}), owned by ${OWNER_EMAIL}`);
}

try {
  await createOrg();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
