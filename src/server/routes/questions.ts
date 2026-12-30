import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import type { z } from "zod";
import { archiveSchema, idSchema } from "../../shared/schemas/common.js";
import {
  bulkQuestionsSchema,
  moveQuestionsSchema,
  questionFilterSchema,
  questionSchema,
} from "../../shared/schemas/question.js";
import { addQuestions } from "../add-questions.js";
import type { Auth } from "../auth.js";
import type { Database } from "../db/index.js";
import {
  criteria,
  examSections,
  examSlots,
  places,
  questions,
  slotQuestions,
} from "../db/schema.js";
import { ApiError, isForeignKeyViolation, notFound } from "../errors.js";
import { assertCanFill, lockExamsWithQuestion } from "../exam-structure.js";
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

  async function assertPlace(id: string | null, organizationId: string) {
    if (id === null) return;
    const [row] = await db
      .select({ id: places.id })
      .from(places)
      .where(and(eq(places.id, id), eq(places.organizationId, organizationId)));
    if (!row) throw new ApiError(400, "invalid_reference");
  }

  /** Refuses when a created exam that is still in use couldn't do without it. */
  async function archiveQuestion(
    tx: Database,
    id: string,
    organizationId: string,
  ) {
    const usedBy = await lockExamsWithQuestion(tx, organizationId, id);
    const [row] = await tx
      .update(questions)
      .set({ archivedAt: new Date() })
      .where(ownedQuestion(id, organizationId))
      .returning({ id: questions.id, archivedAt: questions.archivedAt });
    if (!row) throw notFound();
    for (const exam of usedBy) {
      if (exam.status !== "created" || exam.archivedAt) continue;
      const error = new ApiError(409, "question_needed", exam.title);
      await assertCanFill(tx, organizationId, exam.id, error);
    }
    return row;
  }

  /** Also takes it out of drafts. Fails if a created exam uses it. */
  async function deleteQuestion(
    tx: Database,
    id: string,
    organizationId: string,
  ) {
    const usedBy = await lockExamsWithQuestion(tx, organizationId, id);
    const draftIds = usedBy
      .filter(({ status }) => status === "draft")
      .map((exam) => exam.id);
    if (draftIds.length > 0) {
      const draftSlots = tx
        .select({ id: examSlots.id })
        .from(examSlots)
        .innerJoin(examSections, eq(examSections.id, examSlots.sectionId))
        .where(inArray(examSections.examId, draftIds));
      await tx
        .delete(slotQuestions)
        .where(
          and(
            eq(slotQuestions.questionId, id),
            eq(slotQuestions.organizationId, organizationId),
            inArray(slotQuestions.slotId, draftSlots),
          ),
        );
    }
    const [row] = await tx
      .delete(questions)
      .where(ownedQuestion(id, organizationId))
      .returning({ id: questions.id });
    if (!row) throw notFound();
    return row;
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
      const { archived } = c.req.valid("query");
      const rows = await db
        .select({
          id: questions.id,
          text: questions.text,
          placeId: questions.placeId,
          type: questions.type,
          archivedAt: questions.archivedAt,
        })
        .from(questions)
        .where(
          and(
            eq(questions.organizationId, c.get("organizationId")),
            archived === "true"
              ? isNotNull(questions.archivedAt)
              : isNull(questions.archivedAt),
          ),
        )
        .orderBy(desc(questions.createdAt), questions.id);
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
    .post("/move", zValidator("json", moveQuestionsSchema), async (c) => {
      const { ids, placeId } = c.req.valid("json");
      const organizationId = c.get("organizationId");
      await assertPlace(placeId, organizationId);
      await db.transaction(async (tx) => {
        const moved = await tx
          .update(questions)
          .set({ placeId })
          .where(
            and(
              inArray(questions.id, ids),
              eq(questions.organizationId, organizationId),
            ),
          )
          .returning({ id: questions.id });
        if (moved.length !== ids.length) {
          throw new ApiError(400, "invalid_reference");
        }
      });
      return c.json({ moved: ids.length });
    })
    .post("/bulk", zValidator("json", bulkQuestionsSchema), async (c) =>
      c.json(
        await addQuestions(
          db,
          c.get("organizationId"),
          c.req.valid("json").questions,
        ),
        201,
      ),
    )
    .post("/", zValidator("json", questionSchema), async (c) => {
      const { criteria: input, ...values } = c.req.valid("json");
      const organizationId = c.get("organizationId");
      await assertPlace(values.placeId, organizationId);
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
        await assertPlace(values.placeId, organizationId);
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
        const { id } = c.req.valid("param");
        const organizationId = c.get("organizationId");
        if (c.req.valid("json").archived) {
          return c.json(
            await db.transaction((tx) =>
              archiveQuestion(tx, id, organizationId),
            ),
          );
        }
        const [row] = await db
          .update(questions)
          .set({ archivedAt: null })
          .where(ownedQuestion(id, organizationId))
          .returning({ id: questions.id, archivedAt: questions.archivedAt });
        if (!row) throw notFound();
        return c.json(row);
      },
    )
    // A question in a created exam is archived instead, so history stays complete.
    .delete("/:id", zValidator("param", idSchema), async (c) => {
      const { id } = c.req.valid("param");
      const organizationId = c.get("organizationId");
      try {
        await db.transaction((tx) => deleteQuestion(tx, id, organizationId));
        return c.json({ id, archived: false });
      } catch (error) {
        if (!isForeignKeyViolation(error)) throw error;
      }
      await db.transaction((tx) => archiveQuestion(tx, id, organizationId));
      return c.json({ id, archived: true });
    });
}
