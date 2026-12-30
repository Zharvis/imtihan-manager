import type { PlaceLevel } from "../../shared/schemas/place.ts";
import { includesText, joinNames } from "./format.ts";

export interface Place {
  id: string;
  level: PlaceLevel;
  parentId: string | null;
  name: string;
  /** Directly in it, archived ones included. */
  questionCount: number;
}

export interface BankQuestion {
  id: string;
  text: string;
  placeId: string | null;
}

/** What the tree can show besides a place's ID. */
export const ALL = "all";
export const UNCATEGORIZED = "none";

export const childrenOf = (places: Place[], parentId: string | null) =>
  places.filter((place) => place.parentId === parentId);

/** A place and everything below it. */
export function subtree(places: Place[], id: string): Place[] {
  return places
    .filter((place) => place.id === id)
    .concat(childrenOf(places, id).flatMap((child) => subtree(places, child.id)));
}

/** From the parent up. */
export function ancestorIds(places: Place[], id: string): string[] {
  const parentId = places.find((place) => place.id === id)?.parentId;
  return parentId ? [parentId, ...ancestorIds(places, parentId)] : [];
}

/** From the field down. Empty if there's no such place. */
export const pathNames = (places: Place[], id: string) =>
  [id, ...ancestorIds(places, id)]
    .reverse()
    .flatMap((part) => places.find((place) => place.id === part)?.name ?? []);

/** Like "Matematik › Kalkülüs". */
export const pathText = (names: string[]) => joinNames(names, " › ");

export const placePath = (places: Place[], id: string | null) =>
  (id && pathText(pathNames(places, id))) || "Kategorisiz";

/** Every place with its path, in the order of the tree. */
export const placeOptions = (places: Place[], parentId: string | null = null) =>
  childrenOf(places, parentId)
    .flatMap(({ id }) => subtree(places, id))
    .map(({ id }) => ({ value: id, label: placePath(places, id) }));

export function questionsIn<T extends BankQuestion>(
  questions: T[],
  places: Place[],
  filter: string,
) {
  if (filter === ALL) return questions;
  if (filter === UNCATEGORIZED) {
    return questions.filter(({ placeId }) => placeId === null);
  }
  const ids = new Set(subtree(places, filter).map(({ id }) => id));
  return questions.filter(({ placeId }) => placeId && ids.has(placeId));
}

export const searchQuestions = <T extends BankQuestion>(
  questions: T[],
  search: string,
) => questions.filter(({ text }) => includesText(text, search));
