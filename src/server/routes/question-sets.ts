import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { archiveSchema, idSchema } from "../../shared/schemas/common.js";
import {
  bulkQuestionSetsSchema,
  questionSetSchema,
} from "../../shared/schemas/question-set.js";
import { questionFilterSchema } from "../../shared/schemas/question.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { questions, questionSets } from "../db/schema.js";
import { isForeignKeyViolation, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { loadCriteria } from "../question-selection.js";
import {
  addSets,
  archiveSet,
  createSet,
  deleteSet,
  loadSets,
  restoreSet,
  updateSet,
} from "../question-sets.js";

export function createQuestionSetRoutes(auth: Auth, db: Database) {
  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db), requireAdmin)
    .get("/", zValidator("query", questionFilterSchema), async (c) =>
      c.json(
        await loadSets(
          db,
          c.get("organizationId"),
          c.req.valid("query").archived === "true"
            ? isNotNull(questionSets.archivedAt)
            : isNull(questionSets.archivedAt),
        ),
      ),
    )
    .get("/:id", zValidator("param", idSchema), async (c) => {
      const organizationId = c.get("organizationId");
      const { id } = c.req.valid("param");
      const [set] = await db
        .select({
          id: questionSets.id,
          title: questionSets.title,
          placeId: questionSets.placeId,
        })
        .from(questionSets)
        .where(
          and(
            eq(questionSets.id, id),
            eq(questionSets.organizationId, organizationId),
          ),
        );
      if (!set) throw notFound();
      const rows = await db
        .select({
          id: questions.id,
          type: questions.type,
          text: questions.text,
          minNumber: questions.minNumber,
          maxNumber: questions.maxNumber,
          modelAnswer: questions.modelAnswer,
        })
        .from(questions)
        .where(
          and(
            eq(questions.setId, id),
            eq(questions.organizationId, organizationId),
          ),
        )
        .orderBy(asc(questions.setPosition));
      return c.json({
        ...set,
        questions: await Promise.all(
          rows.map(async (question) => ({
            ...question,
            criteria: await loadCriteria(db, organizationId, question.id),
          })),
        ),
      });
    })
    .post("/bulk", zValidator("json", bulkQuestionSetsSchema), async (c) =>
      c.json(
        await addSets(db, c.get("organizationId"), c.req.valid("json")),
        201,
      ),
    )
    .post("/", zValidator("json", questionSetSchema), async (c) =>
      c.json(
        await createSet(db, c.get("organizationId"), c.req.valid("json")),
        201,
      ),
    )
    .put(
      "/:id",
      zValidator("param", idSchema),
      zValidator("json", questionSetSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        await updateSet(
          db,
          c.get("organizationId"),
          id,
          c.req.valid("json"),
        );
        return c.json({ id });
      },
    )
    .put(
      "/:id/archived",
      zValidator("param", idSchema),
      zValidator("json", archiveSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        return c.json(
          c.req.valid("json").archived
            ? await db.transaction((tx) => archiveSet(tx, organizationId, id))
            : await restoreSet(db, organizationId, id),
        );
      },
    )
    // A set in a created exam is archived instead, so history stays complete.
    .delete("/:id", zValidator("param", idSchema), async (c) => {
      const { id } = c.req.valid("param");
      const organizationId = c.get("organizationId");
      try {
        await db.transaction((tx) => deleteSet(tx, organizationId, id));
        return c.json({ id, archived: false });
      } catch (error) {
        if (!isForeignKeyViolation(error)) throw error;
      }
      await db.transaction((tx) => archiveSet(tx, organizationId, id));
      return c.json({ id, archived: true });
    });
}
