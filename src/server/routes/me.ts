import { Hono } from "hono";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { requireTenant, type TenantEnv } from "../middleware/auth.js";

export function createMeRoutes(auth: Auth, db: Database) {
  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db))
    .get("/", (c) =>
      c.json({ userId: c.get("userId"), isAdmin: c.get("isAdmin") }),
    );
}
