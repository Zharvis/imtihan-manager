import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { organization } from "better-auth/plugins";
import { and, asc, eq, gt } from "drizzle-orm";
import { INVITATION_HEADER } from "../shared/invitation.js";
import { db, type Database } from "./db/index.js";
import * as schema from "./db/schema.js";
import { env } from "./env.js";
import { revokeResetTokens } from "./password-reset.js";

interface AuthOptions {
  /** Skips the invitation check. Only for trusted code such as create-org.ts. */
  allowUninvitedSignUp?: boolean;
}

// Takes the database as an argument so tests can pass in PGlite.
export function createAuth(
  database: Database,
  { allowUninvitedSignUp = false }: AuthOptions = {},
) {
  // The secret invitation ID is required as well as the email. Emails aren't
  // verified, so an email match alone would let anyone claim an invited address.
  async function hasInvitation(email: string, invitationId?: string | null) {
    if (!invitationId) return false;
    const [invitation] = await database
      .select({ id: schema.invitation.id })
      .from(schema.invitation)
      .where(
        and(
          eq(schema.invitation.id, invitationId),
          eq(schema.invitation.email, email.toLowerCase()),
          eq(schema.invitation.status, "pending"),
          gt(schema.invitation.expiresAt, new Date()),
        ),
      );
    return invitation !== undefined;
  }

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      // Links come from an admin or reset-password.ts. Without sendResetPassword,
      // nobody can request one through the API.
      revokeSessionsOnPasswordReset: true,
    },
    // So a database backup holds no usable reset links.
    verification: { storeIdentifier: "hashed" },
    // Organizations are created with `pnpm org:create`, not by users.
    plugins: [
      organization({
        allowUserToCreateOrganization: false,
        // It would take every exam and result along.
        disableOrganizationDeletion: true,
        invitationExpiresIn: 7 * 24 * 60 * 60,
        organizationHooks: {
          // A link made by one organization's admin must not open the next one.
          afterAcceptInvitation: ({ user }) =>
            revokeResetTokens(database, user.id),
        },
      }),
    ],
    trustedOrigins: [env.BETTER_AUTH_URL],
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            if (allowUninvitedSignUp) return;
            const invitationId = ctx?.headers?.get(INVITATION_HEADER);
            if (!(await hasInvitation(user.email, invitationId))) {
              throw new APIError("FORBIDDEN", {
                code: "INVITATION_REQUIRED",
                message: "You need a valid invitation for this email address",
              });
            }
          },
        },
      },
      session: {
        create: {
          // Better Auth starts sessions without an active organization.
          before: async (session) => {
            const [membership] = await database
              .select({ organizationId: schema.member.organizationId })
              .from(schema.member)
              .where(eq(schema.member.userId, session.userId))
              .orderBy(asc(schema.member.createdAt))
              .limit(1);
            return {
              data: {
                ...session,
                activeOrganizationId: membership?.organizationId ?? null,
              },
            };
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

// The Better Auth CLI looks for this export.
export const auth = createAuth(db);
