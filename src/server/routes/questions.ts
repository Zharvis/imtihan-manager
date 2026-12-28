import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import type { z } from "zod";
import { idSchema } from "../../shared/schemas/common.js";
import {
  archiveSchema,
  questionFilterSchema,
  questionSchema,
} from "../../shared/schemas/question.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import { categories, criteria, questions } from "../db/schema.js";
import { ApiError, isForeignKeyViolation, notFound } from "../errors.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import { loadCriteria } from "../question-selection.js";

type CriteriaInput = z.output<typeof questionSchema>["criteria"];

export function createQuestionRoutes(auth: Auth, db: Database) {
  const ownedQuestion = (id: string, organizationId: string) =>
    and(eq(questions.id, id), eq(questions.organizationId, organizationId));

  async function assertCategory(id: string, organizationId: string) {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.id, id),
          eq(categories.organizationId, organizationId),
        ),
      );
    if (!row) throw new ApiError(400, "invalid_reference");
  }

  async function insertCriteria(
    tx: Database,
    organizationId: string,
    questionId: string,
    input: CriteriaInput,
  ) {
    if (input.length === 0) return;
    await tx.insert(criteria).values(
      input.map((criterion, position) => ({
        organizationId,
        questionId,
        position,
        label: criterion.label,
        kind: criterion.kind,
        weight: criterion.weight,
        maxCount: criterion.kind === "count" ? criterion.maxCount : null,
      })),
    );
  }

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db), requireAdmin)
    .get("/", zValidator("query", questionFilterSchema), async (c) => {
      const { categoryId, archived } = c.req.valid("query");
      const rows = await db
        .select({
          id: questions.id,
          text: questions.text,
          categoryId: questions.categoryId,
          categoryName: categories.name,
          archivedAt: questions.archivedAt,
        })
        .from(questions)
        .innerJoin(categories, eq(categories.id, questions.categoryId))
        .where(
          and(
            eq(questions.organizationId, c.get("organizationId")),
            categoryId ? eq(questions.categoryId, categoryId) : undefined,
            archived === "true"
              ? isNotNull(questions.archivedAt)
              : isNull(questions.archivedAt),
          ),
        )
        .orderBy(asc(categories.name), desc(questions.createdAt), questions.id);
      return c.json(rows);
    })
    .get("/:id", zValidator("param", idSchema), async (c) => {
      const organizationId = c.get("organizationId");
      const { id } = c.req.valid("param");
      const [question] = await db
        .select()
        .from(questions)
        .where(ownedQuestion(id, organizationId));
      if (!question) throw notFound();
      return c.json({
        ...question,
        criteria: await loadCriteria(db, organizationId, id),
      });
    })
    .post("/", zValidator("json", questionSchema), async (c) => {
      const { criteria: input, ...values } = c.req.valid("json");
      const organizationId = c.get("organizationId");
      await assertCategory(values.categoryId, organizationId);
      const id = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(questions)
          .values({ ...values, organizationId })
          .returning({ id: questions.id });
        await insertCriteria(tx, organizationId, row!.id, input);
        return row!.id;
      });
      return c.json({ id }, 201);
    })
    .put(
      "/:id",
      zValidator("param", idSchema),
      zValidator("json", questionSchema),
      async (c) => {
        const { criteria: input, ...values } = c.req.valid("json");
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        await assertCategory(values.categoryId, organizationId);
        await db.transaction(async (tx) => {
          const [row] = await tx
            .update(questions)
            .set(values)
            .where(ownedQuestion(id, organizationId))
            .returning({ id: questions.id });
          if (!row) throw notFound();
          await tx
            .delete(criteria)
            .where(
              and(
                eq(criteria.questionId, id),
                eq(criteria.organizationId, organizationId),
              ),
            );
          await insertCriteria(tx, organizationId, id, input);
        });
        return c.json({ id });
      },
    )
    .put(
      "/:id/archived",
      zValidator("param", idSchema),
      zValidator("json", archiveSchema),
      async (c) => {
        const [row] = await db
          .update(questions)
          .set({ archivedAt: c.req.valid("json").archived ? new Date() : null })
          .where(
            ownedQuestion(c.req.valid("param").id, c.get("organizationId")),
          )
          .returning({ id: questions.id, archivedAt: questions.archivedAt });
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    // A question that was ever drawn is archived instead, so history stays complete.
    .delete("/:id", zValidator("param", idSchema), async (c) => {
      const owned = ownedQuestion(
        c.req.valid("param").id,
        c.get("organizationId"),
      );
      try {
        const [row] = await db
          .delete(questions)
          .where(owned)
          .returning({ id: questions.id });
        if (!row) throw notFound();
        return c.json({ id: row.id, archived: false });
      } catch (error) {
        if (!isForeignKeyViolation(error)) throw error;
      }
      const [row] = await db
        .update(questions)
        .set({ archivedAt: new Date() })
        .where(owned)
        .returning({ id: questions.id });
      if (!row) throw notFound();
      return c.json({ id: row.id, archived: true });
    });
}
