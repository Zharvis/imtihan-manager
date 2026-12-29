import { zValidator } from "@hono/zod-validator";
import { and, eq, ne } from "drizzle-orm";
import { Hono } from "hono";
import { isOwnerRole } from "../../shared/roles.js";
import { memberIdSchema } from "../../shared/schemas/member.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { member } from "../db/schema.js";
import { ApiError, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { createResetToken } from "../password-reset.js";

/** Inviting, roles and removal are Better Auth's own endpoints. */
export function createMemberRoutes(auth: Auth, db: Database) {
  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db))
    .post(
      "/:id/password-reset",
      requireAdmin,
      zValidator("param", memberIdSchema),
      async (c) => {
        const organizationId = c.get("organizationId");
        const [target] = await db
          .select({ userId: member.userId, role: member.role })
          .from(member)
          .where(
            and(
              eq(member.id, c.req.valid("param").id),
              eq(member.organizationId, organizationId),
            ),
          );
        if (!target) throw notFound();
        // Whoever holds the link gets the account. So it can't be used to become
        // the owner, or to turn a borrowed session into a lasting one.
        if (isOwnerRole(target.role) || target.userId === c.get("userId")) {
          throw new ApiError(403, "reset_not_allowed");
        }
        // The account would open the other organization's data too.
        const [elsewhere] = await db
          .select({ id: member.id })
          .from(member)
          .where(
            and(
              eq(member.userId, target.userId),
              ne(member.organizationId, organizationId),
            ),
          )
          .limit(1);
        if (elsewhere) throw new ApiError(409, "member_elsewhere");
        const token = await createResetToken(auth, db, target.userId);
        return c.json({ token }, 201);
      },
    );
}
