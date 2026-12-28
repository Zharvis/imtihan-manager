import { zValidator } from "@hono/zod-validator";
import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  createItemSchema,
  itemFilterSchema,
  itemIdSchema,
  updateItemSchema,
} from "../../shared/schemas/item.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { items } from "../db/schema.js";
import { requireTenant, type TenantEnv } from "../middleware/auth.js";

// Another tenant's item gets the same 404 as one that doesn't exist.
const notFound = { error: "Item not found" };

export function createItemRoutes(auth: Auth, db: Database) {
  const ownedItem = (id: string, organizationId: string) =>
    and(eq(items.id, id), eq(items.organizationId, organizationId));

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db))
    .get("/", zValidator("query", itemFilterSchema), async (c) => {
      const { status } = c.req.valid("query");
      const rows = await db
        .select()
        .from(items)
        .where(
          and(
            eq(items.organizationId, c.get("organizationId")),
            status && eq(items.status, status),
          ),
        )
        .orderBy(desc(items.createdAt), desc(items.id));
      return c.json(rows);
    })
    .get("/:id", zValidator("param", itemIdSchema), async (c) => {
      const [item] = await db
        .select()
        .from(items)
        .where(ownedItem(c.req.valid("param").id, c.get("organizationId")));
      return item ? c.json(item) : c.json(notFound, 404);
    })
    .post("/", zValidator("json", createItemSchema), async (c) => {
      const [item] = await db
        .insert(items)
        .values({
          ...c.req.valid("json"),
          organizationId: c.get("organizationId"),
        })
        .returning();
      return c.json(item!, 201);
    })
    .patch(
      "/:id",
      zValidator("param", itemIdSchema),
      zValidator("json", updateItemSchema),
      async (c) => {
        const [item] = await db
          .update(items)
          .set(c.req.valid("json"))
          .where(ownedItem(c.req.valid("param").id, c.get("organizationId")))
          .returning();
        return item ? c.json(item) : c.json(notFound, 404);
      },
    )
    .delete("/:id", zValidator("param", itemIdSchema), async (c) => {
      const [item] = await db
        .delete(items)
        .where(ownedItem(c.req.valid("param").id, c.get("organizationId")))
        .returning({ id: items.id });
      return item ? c.json(item) : c.json(notFound, 404);
    });
}
