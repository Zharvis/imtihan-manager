import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { nameKey } from "../shared/names.js";
import { missingPaths, pathKey, placeIdsByPath } from "../shared/place-paths.js";
import { PLACE_LEVELS } from "../shared/schemas/place.js";
import type { bulkQuestionsSchema } from "../shared/schemas/question.js";
import type { Database } from "./db/index.js";
import { lockOrganization } from "./db/lock.js";
import { places, questions } from "./db/schema.js";
import { withUniqueName } from "./errors.js";

type Rows = z.output<typeof bulkQuestionsSchema>["questions"];

/**
 * Adds a list of questions, and the fields, courses and topics it names that
 * don't exist yet. Skips a question whose text is already in the same place,
 * so a list can be added again.
 */
export function addQuestions(db: Database, organizationId: string, rows: Rows) {
  const add = () =>
    db.transaction(async (tx) => {
      // One list at a time, or two could add the same questions.
      await lockOrganization(tx, organizationId);

      const placeIds = placeIdsByPath(
        await tx
          .select({
            id: places.id,
            parentId: places.parentId,
            name: places.name,
          })
          .from(places)
          .where(eq(places.organizationId, organizationId))
          .orderBy(places.createdAt, places.id),
      );
      const located = rows.map(({ field, course, topic, ...question }) => ({
        ...question,
        path: [field, course, topic].filter((name) => name !== null),
      }));

      const createdPlaces = missingPaths(
        located.map(({ path }) => path),
        placeIds,
      );
      if (createdPlaces.length > 0) {
        await tx.insert(places).values(
          createdPlaces.map((path) => {
            const id = randomUUID();
            placeIds.set(pathKey(path), id);
            return {
              id,
              organizationId,
              level: PLACE_LEVELS[path.length - 1]!,
              parentId: placeIds.get(pathKey(path.slice(0, -1))) ?? null,
              name: path.at(-1)!,
            };
          }),
        );
      }

      const existing = await tx
        .select({ text: questions.text, placeId: questions.placeId })
        .from(questions)
        .where(eq(questions.organizationId, organizationId));
      const questionKey = (text: string, placeId: string | null) =>
        `${placeId} ${nameKey(text)}`;
      const seen = new Set(
        existing.map(({ text, placeId }) => questionKey(text, placeId)),
      );
      const added = located.flatMap(({ path, ...question }) => {
        const placeId = placeIds.get(pathKey(path)) ?? null;
        const key = questionKey(question.text, placeId);
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ ...question, placeId, organizationId }];
      });
      if (added.length > 0) {
        await tx.insert(questions).values(
          added.map((question, index) => ({
            ...question,
            // The bank shows the newest first, so this keeps the list's order.
            createdAt: sql`now() - ${index}::int * interval '1 microsecond'`,
          })),
        );
      }
      return {
        added: added.length,
        skipped: rows.length - added.length,
        createdPlaces,
      };
    });
  return withUniqueName(add);
}
