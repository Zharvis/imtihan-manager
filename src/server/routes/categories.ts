import { zValidator } from "@hono/zod-validator";
import { and, count, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { categorySchema } from "../../shared/schemas/category.js";
import { idSchema } from "../../shared/schemas/common.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { categories, questions } from "../db/schema.js";
import { deleteUnused, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { sortByName } from "../sort.js";

export function createCategoryRoutes(auth: Auth, db: Database) {
  const ownedCategory = (id: string, organizationId: string) =>
    and(eq(categories.id, id), eq(categories.organizationId, organizationId));

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db), requireAdmin)
    .get("/", async (c) => {
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          maxPoints: categories.maxPoints,
          activeQuestionCount: count(questions.id),
        })
        .from(categories)
        .leftJoin(
          questions,
          and(
            eq(questions.categoryId, categories.id),
            isNull(questions.archivedAt),
          ),
        )
        .where(eq(categories.organizationId, c.get("organizationId")))
        .groupBy(categories.id);
      return c.json(sortByName(rows, (row) => row.name));
    })
    .post("/", zValidator("json", categorySchema), async (c) => {
      const [row] = await db
        .insert(categories)
        .values({
          ...c.req.valid("json"),
          organizationId: c.get("organizationId"),
        })
        .returning();
      return c.json(row!, 201);
    })
    .put(
      "/:id",
      zValidator("param", idSchema),
      zValidator("json", categorySchema),
      async (c) => {
        const [row] = await db
          .update(categories)
          .set(c.req.valid("json"))
          .where(
            ownedCategory(c.req.valid("param").id, c.get("organizationId")),
          )
          .returning();
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    .delete("/:id", zValidator("param", idSchema), async (c) => {
      const [row] = await deleteUnused(() =>
        db
          .delete(categories)
          .where(
            ownedCategory(c.req.valid("param").id, c.get("organizationId")),
          )
          .returning({ id: categories.id }),
      );
      if (!row) throw notFound();
      return c.json(row);
    });
}
