import { shortList } from "./format.ts";

/** A column of the list, or one value for every row: typed, or a saved name. */
export type Source =
  | { column: number }
  | { value: string; saved?: boolean }
  | null;
export interface TableRow {
  /** As a spreadsheet counts: a cell with line breaks is still one row. */
  row: number;
  cells: string[];
}

export interface PastedRow {
  row: number;
  problem: string | null;
}

/** What a kind of list reads from the table. */
export interface ListContent {
  rows: PastedRow[];
  /** What's wrong with the list as a whole, if anything. */
  problem?: string | null;
  /** What counts towards the limit, if not the rows. */
  count?: number;
}

/** How one bulk import reads its list. `S` names the parts of a row. */
export interface ListKind<
  S extends Record<string, Source>,
  C extends ListContent,
> {
  split: (text: string) => TableRow[];
  /** Whether the first row names the columns. */
  looksLikeHeader: (table: TableRow[]) => boolean;
  /** Where each part comes from until the admin chooses something else. */
  guessSources: (table: TableRow[], hasHeader: boolean) => S;
  /** Gives the saved names to choose from, and drops chosen ones that are gone. */
  matchSaved: (
    sources: S,
    rows: TableRow[],
  ) => { sources: S; saved: Partial<Record<keyof S, string[]>> };
  /** Reads the rows below the header, if there is one. */
  read: (rows: TableRow[], sources: S, header?: TableRow) => C;
  max: number;
  /** Whether the saved names are there to compare with. */
  isLoaded: boolean;
}

/** What the admin set by hand. */
interface ListChoices<S extends Record<string, Source>> {
  hasHeader?: boolean | null;
  sources?: Partial<S>;
}

/** Reads a pasted list, and tells whether it can be added as it is. */
export function readList<
  S extends Record<string, Source>,
  C extends ListContent,
>(text: string, choices: ListChoices<S>, kind: ListKind<S, C>) {
  const table = kind.split(text);
  const hasHeader = choices.hasHeader ?? kind.looksLikeHeader(table);
  const data = table.slice(hasHeader ? 1 : 0);
  const { sources, saved } = kind.matchSaved(
    {
      ...kind.guessSources(table, hasHeader),
      ...usableChoices(choices.sources ?? {}, countColumns(table)),
    },
    data,
  );
  const header = hasHeader ? table[0] : undefined;
  const content: C = kind.read(data, sources, header);
  const { rows, problem = null, count = rows.length } = content;
  const problems = problem ? [] : rows.filter((row) => row.problem);
  const tooMany = count > kind.max;
  const isReadable = rows.length > 0 && !problem && !tooMany;
  return {
    ...content,
    count,
    hasHeader,
    columns: columnItems(table),
    sources,
    saved,
    problems,
    tooMany,
    /** Whether it's worth a preview. Single rows can still have problems. */
    isReadable,
    isReady: isReadable && problems.length === 0 && kind.isLoaded,
  };
}

/** Splits rows as a spreadsheet does, with line breaks inside quoted cells. */
export function splitRows(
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

/** Drops choices from an earlier list that point past this one's columns. */
const usableChoices = <T extends Record<string, Source>>(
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

export const listProblems = (rows: PastedRow[]) =>
  shortList(
    rows.map(({ row, problem }) => `${row}. satır (${problem})`),
    "satır",
  );

const shorten = (text: string) =>
  text.length > 40 ? `${text.slice(0, 40).trimEnd()}…` : text;

/** A list's columns to choose from, each with a sample. */
const columnItems = (table: TableRow[]) =>
  Array.from({ length: countColumns(table) }, (_, index) => {
    const sample = table.find(({ cells }) => cells[index])?.cells[index] ?? "";
    return {
      value: String(index),
      label: `${index + 1}. sütun${sample && `: ${shorten(sample)}`}`,
    };
  });
