import { zValidator } from "@hono/zod-validator";
import { and, countDistinct, eq, inArray, isNull, ne } from "drizzle-orm";
import { Hono } from "hono";
import { nameKey } from "../../shared/names.js";
import { idSchema } from "../../shared/schemas/common.js";
import { PLACE_LEVELS, placeSchema } from "../../shared/schemas/place.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { places, questions, questionSets } from "../db/schema.js";
import {
  ApiError,
  deleteUnused,
  notFound,
  withUniqueName,
} from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { sortByName } from "../sort.js";

export function createPlaceRoutes(auth: Auth, db: Database) {
  const ownedPlace = (id: string, organizationId: string) =>
    and(eq(places.id, id), eq(places.organizationId, organizationId));

  async function levelUnder(parentId: string | null, organizationId: string) {
    if (parentId === null) return PLACE_LEVELS[0];
    const [parent] = await db
      .select({ level: places.level })
      .from(places)
      .where(ownedPlace(parentId, organizationId));
    const level = parent && PLACE_LEVELS[PLACE_LEVELS.indexOf(parent.level) + 1];
    if (!level) throw new ApiError(400, "invalid_reference");
    return level;
  }

  async function assertNameFree(
    name: string,
    parentId: string | null,
    organizationId: string,
    exceptId?: string,
  ) {
    const siblings = await db
      .select({ name: places.name })
      .from(places)
      .where(
        and(
          eq(places.organizationId, organizationId),
          parentId ? eq(places.parentId, parentId) : isNull(places.parentId),
          exceptId ? ne(places.id, exceptId) : undefined,
        ),
      );
    if (siblings.some((other) => nameKey(other.name) === nameKey(name))) {
      throw new ApiError(409, "place_name_taken");
    }
  }

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db), requireAdmin)
    .get("/", async (c) => {
      const rows = await db
        .select({
          id: places.id,
          level: places.level,
          parentId: places.parentId,
          name: places.name,
          questionCount: countDistinct(questions.id),
          setCount: countDistinct(questionSets.id),
        })
        .from(places)
        .leftJoin(questions, eq(questions.placeId, places.id))
        .leftJoin(questionSets, eq(questionSets.placeId, places.id))
        .where(eq(places.organizationId, c.get("organizationId")))
        .groupBy(places.id);
      return c.json(sortByName(rows, (row) => row.name));
    })
    .post("/", zValidator("json", placeSchema), async (c) => {
      const { name, parentId } = c.req.valid("json");
      const organizationId = c.get("organizationId");
      const level = await levelUnder(parentId, organizationId);
      await assertNameFree(name, parentId, organizationId);
      const [row] = await withUniqueName(() =>
        db
          .insert(places)
          .values({ organizationId, level, parentId, name })
          .returning({ id: places.id }),
      );
      return c.json(row!, 201);
    })
    // Moving keeps the level, so a course's topics always fit where it goes.
    .put(
      "/:id",
      zValidator("param", idSchema),
      zValidator("json", placeSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const { name, parentId } = c.req.valid("json");
        const organizationId = c.get("organizationId");
        const [place] = await db
          .select({ level: places.level })
          .from(places)
          .where(ownedPlace(id, organizationId));
        if (!place) throw notFound();
        if ((await levelUnder(parentId, organizationId)) !== place.level) {
          throw new ApiError(400, "invalid_reference");
        }
        await assertNameFree(name, parentId, organizationId, id);
        const [row] = await withUniqueName(() =>
          db
            .update(places)
            .set({ name, parentId })
            .where(ownedPlace(id, organizationId))
            .returning({ id: places.id }),
        );
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    // Takes everything below along. Its questions and sets move up to the parent.
    .delete("/:id", zValidator("param", idSchema), async (c) => {
      const { id } = c.req.valid("param");
      const organizationId = c.get("organizationId");
      await deleteUnused(() =>
        db.transaction(async (tx) => {
          const [place] = await tx
            .select({ parentId: places.parentId })
            .from(places)
            .where(ownedPlace(id, organizationId))
            .for("update");
          if (!place) throw notFound();
          const removed = [id];
          let parents = [id];
          while (parents.length > 0) {
            const children = await tx
              .select({ id: places.id })
              .from(places)
              .where(
                and(
                  inArray(places.parentId, parents),
                  eq(places.organizationId, organizationId),
                ),
              );
            parents = children.map((child) => child.id);
            removed.push(...parents);
          }
          await tx
            .update(questions)
            .set({ placeId: place.parentId })
            .where(
              and(
                inArray(questions.placeId, removed),
                eq(questions.organizationId, organizationId),
              ),
            );
          await tx
            .update(questionSets)
            .set({ placeId: place.parentId })
            .where(
              and(
                inArray(questionSets.placeId, removed),
                eq(questionSets.organizationId, organizationId),
              ),
            );
          await tx
            .delete(places)
            .where(
              and(
                inArray(places.id, removed),
                eq(places.organizationId, organizationId),
              ),
            );
        }),
      );
      return c.json({ id });
    });
}
