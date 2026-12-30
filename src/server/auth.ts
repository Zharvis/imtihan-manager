import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, getOAuthState } from "better-auth/api";
import { organization } from "better-auth/plugins";
import { and, asc, eq, gt } from "drizzle-orm";
import { INVITATION_HEADER, INVITATION_STATE_KEY } from "../shared/invitation.js";
import { db, type Database } from "./db/index.js";
import * as schema from "./db/schema.js";
import { env } from "./env.js";
import { revokeResetTokens } from "./password-reset.js";

interface AuthOptions {
  /** Skips the invitation check. Only for trusted code such as create-org.ts. */
  allowUninvitedSignUp?: boolean;
}

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // People sharing a computer must be able to pick their own account.
        prompt: "select_account" as const,
        // The app shows no profile pictures, so it doesn't keep them.
        mapProfileToUser: () => ({ image: undefined }),
      }
    : undefined;

export const googleEnabled = google !== undefined;

// Google is only asked who someone is, so its tokens aren't kept.
const NO_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
};

/** Google's redirect back has no header of ours, so the ID waits in the state. */
async function invitationIdFromState() {
  const id = (await getOAuthState())?.[INVITATION_STATE_KEY];
  return typeof id === "string" ? id : null;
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
    socialProviders: google ? { google } : {},
    account: {
      updateAccountOnSignIn: false,
      // A matching email isn't enough to link Google to an existing account.
      // Emails aren't verified, so whoever signed up with it first may be
      // someone else, and would share the account. People link it signed in.
      accountLinking: { disableImplicitLinking: true },
    },
    // For failures that lost track of the page they started from.
    onAPIError: { errorURL: new URL("/login", env.BETTER_AUTH_URL).href },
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
      account: {
        create: {
          before: async (account) => ({ data: { ...account, ...NO_TOKENS } }),
        },
        update: {
          before: async (account) => ({ data: { ...account, ...NO_TOKENS } }),
        },
      },
      user: {
        create: {
          before: async (user, ctx) => {
            if (allowUninvitedSignUp) return;
            const invitationId =
              ctx?.headers?.get(INVITATION_HEADER) ??
              (await invitationIdFromState());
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
