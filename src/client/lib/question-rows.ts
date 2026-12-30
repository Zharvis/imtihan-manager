import { nameKey } from "../../shared/names.ts";
import {
  missingPaths,
  placeIdsByPath,
  type PlacePath,
} from "../../shared/place-paths.ts";
import { PLACE_LEVELS, type PlaceLevel } from "../../shared/schemas/place.ts";
import { bulkQuestionRowSchema, MAX_BULK_QUESTIONS } from "../../shared/schemas/question.ts";
import {
  countColumns,
  readSource,
  splitRows,
  type ListKind,
  type PastedRow,
  type Source,
  type TableRow,
} from "./pasted-list.ts";
import { pathNames, type PlaceNode } from "./places.ts";

export const QUESTION_PARTS = ["text", "modelAnswer", ...PLACE_LEVELS] as const;
export type QuestionPart = (typeof QUESTION_PARTS)[number];

export type Sources = Record<QuestionPart, Source>;
export type PlaceSources = Record<PlaceLevel, Source>;

export interface QuestionRow extends PastedRow, Record<QuestionPart, string> {}

const HEADERS: Record<string, QuestionPart> = {
  soru: "text",
  sorular: "text",
  sorumetni: "text",
  cevap: "modelAnswer",
  cevabı: "modelAnswer",
  cevaplar: "modelAnswer",
  örnekcevap: "modelAnswer",
  doğrucevap: "modelAnswer",
  yanıt: "modelAnswer",
  alan: "field",
  alanı: "field",
  alanadı: "field",
  ders: "course",
  dersi: "course",
  dersadı: "course",
  konu: "topic",
  konusu: "topic",
  konuadı: "topic",
};

// Without a header the question comes last, after as many places as there are.
const DEFAULT_ORDER: QuestionPart[] = [...PLACE_LEVELS, "text"];

/**
 * Reads rows copied from a spreadsheet. Questions are full of commas and some
 * semicolons, so only semicolons that split every row alike count.
 */
function readTable(text: string): TableRow[] {
  if (!text.includes("\t")) {
    const rows = splitRows(text, ";");
    const columns = countColumns(rows);
    if (columns > 1 && rows.every(({ cells }) => cells.length === columns)) {
      return rows;
    }
  }
  return splitRows(text, "\t");
}

/** What each cell of the first row names, if anything. */
export const readHeader = (table: TableRow[]) =>
  (table[0]?.cells ?? []).map(
    (cell) => HEADERS[cell.toLocaleLowerCase("tr").replace(/[^\p{L}]/gu, "")],
  );

/** Whether the first row names the columns. */
function looksLikeHeader(table: TableRow[]) {
  const known = readHeader(table).filter((part) => part !== undefined);
  return known.includes("text") || new Set(known).size > 1;
}

/** Finds the columns by their header, or else by their order. */
function guessSources(table: TableRow[], hasHeader: boolean): Sources {
  const header = hasHeader ? readHeader(table) : [];
  const parts = header.some(Boolean)
    ? header
    : [...DEFAULT_ORDER.slice(-countColumns(table)), "modelAnswer"];
  const find = (part: QuestionPart): Source => {
    const column = parts.indexOf(part);
    return column >= 0 && column < countColumns(table) ? { column } : null;
  };
  return {
    text: find("text"),
    modelAnswer: find("modelAnswer"),
    field: find("field"),
    course: find("course"),
    topic: find("topic"),
  };
}

/** The places a header names. The other columns of a set list are its questions. */
export function guessPlaceSources(
  table: TableRow[],
  hasHeader: boolean,
): PlaceSources {
  const header = hasHeader ? readHeader(table) : [];
  const find = (level: PlaceLevel): Source => {
    const column = header.indexOf(level);
    return column >= 0 ? { column } : null;
  };
  return {
    field: find("field"),
    course: find("course"),
    topic: find("topic"),
  };
}

/** Fills the levels above the list's own columns from a place's path. */
function withPlace<T extends PlaceSources>(
  sources: T,
  path: PlacePath,
): T {
  const filled: PlaceSources = { ...sources };
  for (const [depth, level] of PLACE_LEVELS.entries()) {
    const value = path[depth];
    if (sources[level] || value === undefined) break;
    filled[level] = { value, saved: true };
  }
  return { ...sources, ...filled };
}

/**
 * The saved names to choose from at each level: those below what the rows have
 * above it. A chosen one that's no longer among them is dropped.
 */
function matchPlaces<T extends PlaceSources>(
  sources: T,
  data: TableRow[],
  places: PlaceNode[],
): { sources: T; saved: Record<PlaceLevel, string[]> } {
  const matched: PlaceSources = { ...sources };
  const saved: Record<PlaceLevel, string[]> = {
    field: [],
    course: [],
    topic: [],
  };
  // Without a row yet, one value for the whole list still leads somewhere.
  let rows: { cells: string[]; parentId: string | null }[] = (
    data.length > 0 ? data : [{ cells: [] }]
  ).map(({ cells }) => ({ cells, parentId: null }));
  for (const level of PLACE_LEVELS) {
    const parentIds = new Set(rows.map(({ parentId }) => parentId));
    const names = new Map<string, string>();
    const ids = new Map<string, string>();
    for (const { id, parentId, name } of places) {
      if (!parentIds.has(parentId)) continue;
      const key = nameKey(name);
      if (!names.has(key)) names.set(key, name);
      if (!ids.has(`${parentId}\n${key}`)) ids.set(`${parentId}\n${key}`, id);
    }
    saved[level] = [...names.values()];
    const source = sources[level];
    if (source && "value" in source && source.saved) {
      const value = names.get(nameKey(source.value));
      matched[level] = value === undefined ? null : { value, saved: true };
    }
    rows = rows.flatMap(({ cells, parentId }) => {
      const name = readSource(matched[level], cells);
      const id = ids.get(`${parentId}\n${nameKey(name)}`);
      return id === undefined ? [] : [{ cells, parentId: id }];
    });
  }
  return { sources: { ...sources, ...matched }, saved };
}

function readQuestions(data: TableRow[], sources: Sources): QuestionRow[] {
  return data.map(({ row, cells }) => {
    const read = (part: QuestionPart) => readSource(sources[part], cells);
    const question = {
      text: read("text"),
      modelAnswer: read("modelAnswer"),
      field: read("field"),
      course: read("course"),
      topic: read("topic"),
    };
    return { row, ...question, problem: findProblem(question) };
  });
}

export function findPlaceProblem(row: Record<PlaceLevel, string>) {
  if (row.course && !row.field) return "Alan eksik";
  if (row.topic && !row.course) {
    return row.field ? "Ders eksik" : "Alan ve ders eksik";
  }
  return null;
}

function findProblem(question: Record<QuestionPart, string>) {
  if (!question.text) return "Soru eksik";
  const placeProblem = findPlaceProblem(question);
  if (placeProblem) return placeProblem;
  return bulkQuestionRowSchema.safeParse(question).success
    ? null
    : "Metin çok uzun";
}

const pathOfRow = (row: Record<PlaceLevel, string>): PlacePath =>
  PLACE_LEVELS.map((level) => row[level]).filter(Boolean);

/** The places the usable rows name that don't exist yet. */
export const findNewPlaces = (
  rows: (PastedRow & Record<PlaceLevel, string>)[],
  places: PlaceNode[],
) =>
  missingPaths(
    rows.filter(({ problem }) => !problem).map(pathOfRow),
    placeIdsByPath(places),
  );

/** What lists have in common whose rows go to a place, by default the given one. */
export const placeListKind = <T extends PlaceSources>(
  places: PlaceNode[] | undefined,
  placeId: string | undefined,
  guess: (table: TableRow[], hasHeader: boolean) => T,
) => ({
  split: readTable,
  looksLikeHeader,
  guessSources: (table: TableRow[], hasHeader: boolean) =>
    withPlace(
      guess(table, hasHeader),
      placeId ? pathNames(places ?? [], placeId) : [],
    ),
  matchSaved: (sources: T, rows: TableRow[]) =>
    matchPlaces(sources, rows, places ?? []),
  max: MAX_BULK_QUESTIONS,
  isLoaded: places !== undefined,
});

/** One question per row. */
export const questionList = (
  places: PlaceNode[] | undefined,
  placeId?: string,
): ListKind<Sources, { rows: QuestionRow[] }> => ({
  ...placeListKind(places, placeId, guessSources),
  read: (rows, sources) => ({ rows: readQuestions(rows, sources) }),
});
