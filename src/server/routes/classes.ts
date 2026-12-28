import { zValidator } from "@hono/zod-validator";
import { and, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { classSchema } from "../../shared/schemas/class.js";
import { idSchema } from "../../shared/schemas/common.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { classes, students } from "../db/schema.js";
import { deleteUnused, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { sortByName } from "../sort.js";

export function createClassRoutes(auth: Auth, db: Database) {
  const ownedClass = (id: string, organizationId: string) =>
    and(eq(classes.id, id), eq(classes.organizationId, organizationId));

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db), requireAdmin)
    .get("/", async (c) => {
      const rows = await db
        .select({
          id: classes.id,
          name: classes.name,
          studentCount: count(students.id),
        })
        .from(classes)
        .leftJoin(students, eq(students.classId, classes.id))
        .where(eq(classes.organizationId, c.get("organizationId")))
        .groupBy(classes.id);
      return c.json(sortByName(rows, (row) => row.name));
    })
    .get("/:id", zValidator("param", idSchema), async (c) => {
      const [row] = await db
        .select()
        .from(classes)
        .where(ownedClass(c.req.valid("param").id, c.get("organizationId")));
      if (!row) throw notFound();
      return c.json(row);
    })
    .post("/", zValidator("json", classSchema), async (c) => {
      const [row] = await db
        .insert(classes)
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
      zValidator("json", classSchema),
      async (c) => {
        const [row] = await db
          .update(classes)
          .set(c.req.valid("json"))
          .where(ownedClass(c.req.valid("param").id, c.get("organizationId")))
          .returning();
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    .delete("/:id", zValidator("param", idSchema), async (c) => {
      const [row] = await deleteUnused(() =>
        db
          .delete(classes)
          .where(ownedClass(c.req.valid("param").id, c.get("organizationId")))
          .returning({ id: classes.id }),
      );
      if (!row) throw notFound();
      return c.json(row);
    });
}
