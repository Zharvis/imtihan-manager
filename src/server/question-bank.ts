import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull } from "drizzle-orm";
import {
  missingPaths,
  pathKey,
  placeIdsByPath,
  type PlacePath,
} from "../shared/place-paths.js";
import { PLACE_LEVELS } from "../shared/schemas/place.js";
import type { Content } from "../shared/schemas/question.js";
import type { Criterion } from "../shared/scoring.js";
import type { Database } from "./db/index.js";
import { criteria, places, questions, questionSets } from "./db/schema.js";
import { ApiError } from "./errors.js";

/** A set's questions are only reached through their set. */
export const ownedQuestion = (id: string, organizationId: string) =>
  and(
    eq(questions.id, id),
    eq(questions.organizationId, organizationId),
    isNull(questions.setId),
  );

export const ownedSet = (id: string, organizationId: string) =>
  and(eq(questionSets.id, id), eq(questionSets.organizationId, organizationId));

export async function assertPlace(
  db: Database,
  organizationId: string,
  id: string | null,
) {
  if (id === null) return;
  const [row] = await db
    .select({ id: places.id })
    .from(places)
    .where(and(eq(places.id, id), eq(places.organizationId, organizationId)));
  if (!row) throw new ApiError(400, "invalid_reference");
}

export function loadCriteria(
  db: Database,
  organizationId: string,
  questionId: string,
): Promise<Criterion[]> {
  return db
    .select({
      id: criteria.id,
      label: criteria.label,
      kind: criteria.kind,
      weight: criteria.weight,
      maxCount: criteria.maxCount,
    })
    .from(criteria)
    .where(
      and(
        eq(criteria.questionId, questionId),
        eq(criteria.organizationId, organizationId),
      ),
    )
    .orderBy(asc(criteria.position));
}

export async function insertCriteria(
  tx: Database,
  organizationId: string,
  questionId: string,
  input: Content["criteria"],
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

export async function replaceCriteria(
  tx: Database,
  organizationId: string,
  questionId: string,
  input: Content["criteria"],
) {
  await tx
    .delete(criteria)
    .where(
      and(
        eq(criteria.questionId, questionId),
        eq(criteria.organizationId, organizationId),
      ),
    );
  await insertCriteria(tx, organizationId, questionId, input);
}

/** Adds the places that don't exist yet. Lock the organization first. */
export async function ensurePlaces(
  tx: Database,
  organizationId: string,
  paths: PlacePath[],
) {
  const placeIds = placeIdsByPath(
    await tx
      .select({ id: places.id, parentId: places.parentId, name: places.name })
      .from(places)
      .where(eq(places.organizationId, organizationId))
      .orderBy(places.createdAt, places.id),
  );
  const createdPlaces = missingPaths(paths, placeIds);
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
  return {
    createdPlaces,
    placeIdOf: (path: PlacePath) => placeIds.get(pathKey(path)) ?? null,
  };
}
