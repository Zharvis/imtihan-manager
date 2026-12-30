import { fillNumber, type NumberRange } from "../../shared/number-question.ts";
import type { PlaceLevel } from "../../shared/schemas/place.ts";
import { setName } from "../../shared/schemas/question-set.ts";
import { includesText, joinNames, shortList } from "./format.ts";

export interface Place {
  id: string;
  level: PlaceLevel;
  parentId: string | null;
  name: string;
  /** Directly in it, archived ones included. */
  questionCount: number;
  setCount: number;
}

/** All that's needed to find a place's path. */
export type PlaceNode = Pick<Place, "id" | "parentId" | "name">;

export interface BankQuestion {
  id: string;
  text: string;
  placeId: string | null;
  /** Where searching looks, if not just in the text. */
  searchText?: string;
}

/** A row where archived ones are listed beside active ones. */
export interface ArchivableQuestion extends BankQuestion {
  archived: boolean;
}

/** A question set as a row of the bank, named by its title or first question. */
export interface BankSet extends ArchivableQuestion {
  length: number;
}

/** A question as a row of the bank, with its range where its number goes. */
export const bankQuestion = <T extends { text: string } & NumberRange>(
  question: T,
) => ({ ...question, text: fillNumber(question.text, question) });

export const bankSet = (set: {
  id: string;
  title: string | null;
  placeId: string | null;
  archivedAt: string | null;
  questions: ({ text: string } & NumberRange)[];
}): BankSet => ({
  id: set.id,
  text: setName(set),
  placeId: set.placeId,
  searchText: [
    set.title,
    ...set.questions.map((question) => fillNumber(question.text, question)),
  ].join("\n"),
  length: set.questions.length,
  archived: set.archivedAt !== null,
});

/** Like "3 soru ve 1 soru seti". */
export const countText = (questions: number, sets: number) =>
  [
    (questions > 0 || sets === 0) && `${questions} soru`,
    sets > 0 && `${sets} soru seti`,
  ]
    .filter(Boolean)
    .join(" ve ");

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
export function ancestorIds(places: PlaceNode[], id: string): string[] {
  const parentId = places.find((place) => place.id === id)?.parentId;
  return parentId ? [parentId, ...ancestorIds(places, parentId)] : [];
}

/** From the field down. Empty if there's no such place. */
export const pathNames = (places: PlaceNode[], id: string) =>
  [id, ...ancestorIds(places, id)]
    .reverse()
    .flatMap((part) => places.find((place) => place.id === part)?.name ?? []);

/** Like "Matematik › Kalkülüs". */
export const pathText = (names: string[]) => joinNames(names, " › ");

export const listPaths = (paths: string[][]) =>
  shortList(paths.map(pathText), "kayıt");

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
) => questions.filter(({ text, searchText }) =>
    includesText(searchText ?? text, search),
  );
