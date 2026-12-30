import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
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
  examSections,
  examSlots,
  questions,
  questionSets,
  slotQuestions,
} from "../db/schema.js";
import { ApiError, isForeignKeyViolation, notFound } from "../errors.js";
import { assertCanFill, lockExamsWithQuestion } from "../exam-structure.js";
import {
  requireAdmin,
  requireTenant,
  type TenantEnv,
} from "../middleware/auth.js";
import {
  assertPlace,
  insertCriteria,
  replaceCriteria,
} from "../question-bank.js";
import { loadCriteria } from "../question-selection.js";

export function createQuestionRoutes(auth: Auth, db: Database) {
  // A set's questions are only reached through their set.
  const ownedQuestion = (id: string, organizationId: string) =>
    and(
      eq(questions.id, id),
      eq(questions.organizationId, organizationId),
      isNull(questions.setId),
    );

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

  return new Hono<TenantEnv>()
    .use(requireTenant(auth, db), requireAdmin)
    .get("/", zValidator("query", questionFilterSchema), async (c) => {
      const { archived } = c.req.valid("query");
      const rows = await db
        .select({
          id: questions.id,
          text: questions.text,
          minNumber: questions.minNumber,
          maxNumber: questions.maxNumber,
          placeId: questions.placeId,
          type: questions.type,
          archivedAt: questions.archivedAt,
          createdAt: questions.createdAt,
        })
        .from(questions)
        .where(
          and(
            eq(questions.organizationId, c.get("organizationId")),
            isNull(questions.setId),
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
      const { ids, setIds, placeId } = c.req.valid("json");
      const organizationId = c.get("organizationId");
      await assertPlace(db, organizationId, placeId);
      await db.transaction(async (tx) => {
        const moved = await tx
          .update(questions)
          .set({ placeId })
          .where(
            and(
              inArray(questions.id, ids),
              eq(questions.organizationId, organizationId),
              isNull(questions.setId),
            ),
          )
          .returning({ id: questions.id });
        const movedSets = await tx
          .update(questionSets)
          .set({ placeId })
          .where(
            and(
              inArray(questionSets.id, setIds),
              eq(questionSets.organizationId, organizationId),
            ),
          )
          .returning({ id: questionSets.id });
        if (
          moved.length !== ids.length ||
          movedSets.length !== setIds.length
        ) {
          throw new ApiError(400, "invalid_reference");
        }
      });
      return c.json({ moved: ids.length + setIds.length });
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
      await assertPlace(db, organizationId, values.placeId);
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
        await assertPlace(db, organizationId, values.placeId);
        await db.transaction(async (tx) => {
          const [question] = await tx
            .select({ type: questions.type })
            .from(questions)
            .where(ownedQuestion(id, organizationId))
            .for("update");
          if (!question) throw notFound();
          if (question.type !== values.type) {
            throw new ApiError(409, "question_type_locked");
          }
          await tx
            .update(questions)
            .set(values)
            .where(ownedQuestion(id, organizationId));
          await replaceCriteria(tx, organizationId, id, input);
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
