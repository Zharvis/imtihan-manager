import { nameKey } from "../../shared/names.ts";
import type { PlacePath } from "../../shared/place-paths.ts";
import { PLACE_LEVELS, type PlaceLevel } from "../../shared/schemas/place.ts";
import { bulkQuestionRowSchema } from "../../shared/schemas/question.ts";
import { shortList } from "./format.ts";
import type { Place } from "./places.ts";

export const QUESTION_PARTS = ["text", "modelAnswer", ...PLACE_LEVELS] as const;
export type QuestionPart = (typeof QUESTION_PARTS)[number];

/** A column of the list, or one value for every row: typed, or a saved name. */
export type Source =
  | { column: number }
  | { value: string; saved?: boolean }
  | null;
export type Sources = Record<QuestionPart, Source>;
export type PlaceSources = Record<PlaceLevel, Source>;

export interface TableRow {
  /** As a spreadsheet counts: a cell with line breaks is still one row. */
  row: number;
  cells: string[];
}

export interface QuestionRow extends Record<QuestionPart, string> {
  row: number;
  problem: string | null;
}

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

/** Splits rows as a spreadsheet does, with line breaks inside quoted cells. */
export function splitCells(
  text: string,
  separator: "\t" | ";" | ",",
): TableRow[] {
  // Quotes only wrap a cell when they close right before the next one. A
  // question can start with a quotation too, and a lone quote can be a ditto
  // mark, which mustn't take the rows up to the next one with it.
  const quoted = new RegExp(
    `"(?!${separator}|[\\r\\n]+[^"]*${separator})([^"]*(?:""[^"]*)*)"(?=${separator}|[\\r\\n]|$)`,
    "y",
  );
  const plain = new RegExp(`[^${separator}\\r\\n]*`, "y");
  const rows: string[][] = [[]];
  for (let position = 0; ; position++) {
    quoted.lastIndex = plain.lastIndex = position;
    const wrapped = quoted.exec(text);
    const [raw] = wrapped ?? plain.exec(text)!;
    rows.at(-1)!.push((wrapped?.[1]?.replaceAll('""', '"') ?? raw).trim());
    position += raw.length;
    if (position >= text.length) break;
    if (text[position] === separator) continue;
    if (text.startsWith("\r\n", position)) position++;
    rows.push([]);
  }
  return rows
    .map((cells, index) => ({ row: index + 1, cells }))
    .filter(({ cells }) => cells.some(Boolean));
}

export const countColumns = (table: TableRow[]) =>
  table.reduce((most, { cells }) => Math.max(most, cells.length), 0);

/**
 * Reads rows copied from a spreadsheet. Questions are full of commas and some
 * semicolons, so only semicolons that split every row alike count.
 */
export function readTable(text: string): TableRow[] {
  if (!text.includes("\t")) {
    const rows = splitCells(text, ";");
    const columns = countColumns(rows);
    if (columns > 1 && rows.every(({ cells }) => cells.length === columns)) {
      return rows;
    }
  }
  return splitCells(text, "\t");
}

/** What each cell of the first row names, if anything. */
export const readHeader = (table: TableRow[]) =>
  (table[0]?.cells ?? []).map(
    (cell) => HEADERS[cell.toLocaleLowerCase("tr").replace(/[^\p{L}]/gu, "")],
  );

/** Whether the first row names the columns. */
export function looksLikeHeader(table: TableRow[]) {
  const known = readHeader(table).filter((part) => part !== undefined);
  return known.includes("text") || new Set(known).size > 1;
}

/** Finds the columns by their header, or else by their order. */
export function guessSources(table: TableRow[], hasHeader: boolean): Sources {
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
export function withPlace<T extends PlaceSources>(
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

/** Drops choices from an earlier list that point past this one's columns. */
export const usableChoices = <T extends Record<string, Source>>(
  choices: Partial<T>,
  columnCount: number,
) =>
  Object.fromEntries(
    Object.entries(choices).filter(
      ([, source]) =>
        !source || !("column" in source) || source.column < columnCount,
    ),
  ) as Partial<T>;

export function readSource(source: Source, cells: string[]) {
  if (!source) return "";
  return "value" in source ? source.value.trim() : (cells[source.column] ?? "");
}

/**
 * The saved names to choose from at each level: those below what the rows have
 * above it. A chosen one that's no longer among them is dropped.
 */
export function matchPlaces<T extends PlaceSources>(
  sources: T,
  table: TableRow[],
  hasHeader: boolean,
  places: Pick<Place, "id" | "parentId" | "name">[],
): { sources: T; saved: Record<PlaceLevel, string[]> } {
  const matched: PlaceSources = { ...sources };
  const saved: Record<PlaceLevel, string[]> = {
    field: [],
    course: [],
    topic: [],
  };
  const data = table.slice(hasHeader ? 1 : 0);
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

export function readQuestions(
  table: TableRow[],
  sources: Sources,
  hasHeader: boolean,
): QuestionRow[] {
  return table.slice(hasHeader ? 1 : 0).map(({ row, cells }) => {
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

export const listProblems = (
  rows: { row: number; problem: string | null }[],
) =>
  shortList(
    rows.map(({ row, problem }) => `${row}. satır (${problem})`),
    "satır",
  );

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

export const pathOfRow = (row: Record<PlaceLevel, string>): PlacePath =>
  PLACE_LEVELS.map((level) => row[level]).filter(Boolean);
