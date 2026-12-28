import { and, eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { isAdminRole } from "../../shared/roles.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { member } from "../db/schema.js";
import { ApiError } from "../errors.js";

export interface TenantEnv {
  Variables: {
    userId: string;
    organizationId: string;
    role: string;
    isAdmin: boolean;
  };
}

/** Requires a session whose user is a member of its active organization. */
export function requireTenant(auth: Auth, db: Database) {
  return createMiddleware<TenantEnv>(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Unauthorized" }, 401);

    const organizationId = session.session.activeOrganizationId;
    if (!organizationId) {
      return c.json({ error: "No active organization" }, 403);
    }

    // A session keeps its active organization after the user is removed from it,
    // so membership has to be checked on every request.
    const [membership] = await db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.userId, session.user.id),
          eq(member.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!membership) {
      return c.json({ error: "Not a member of this organization" }, 403);
    }

    c.set("userId", session.user.id);
    c.set("organizationId", organizationId);
    c.set("role", membership.role);
    c.set("isAdmin", isAdminRole(membership.role));
    await next();
  });
}

/** Requires an owner or admin. Goes after requireTenant. */
export const requireAdmin = createMiddleware<TenantEnv>(async (c, next) => {
  if (!c.get("isAdmin")) throw new ApiError(403, "admin_only");
  await next();
});
