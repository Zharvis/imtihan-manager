import { bulkSetSchema, SET_LENGTH } from "../../shared/schemas/question-set.ts";
import { PLACE_LEVELS, type PlaceLevel } from "../../shared/schemas/place.ts";
import { modelAnswer, questionText } from "../../shared/schemas/question.ts";
import {
  countColumns,
  findPlaceProblem,
  readHeader,
  readSource,
  type PlaceSources,
  type TableRow,
} from "./question-rows.ts";

export interface SetRow extends Record<PlaceLevel, string> {
  row: number;
  questions: { text: string; modelAnswer: string }[];
  problem: string | null;
}

export type SetColumnRole = "text" | "modelAnswer" | "skip";

export interface SetColumn {
  column: number;
  role: SetColumnRole;
}

interface Options {
  withAnswers: boolean;
  hasHeader: boolean;
  /** Their columns aren't read as questions. */
  sources: PlaceSources;
  /** What the admin chose for a column, by its index. */
  choices?: Record<number, SetColumnRole>;
}

/**
 * What each column that holds no place is. Without a choice or a header that
 * names the questions, a question's column is followed by its answer's.
 */
function readColumns(
  table: TableRow[],
  { withAnswers, hasHeader, sources, choices = {} }: Options,
): SetColumn[] {
  const placeColumns = new Set(
    PLACE_LEVELS.flatMap((level) => {
      const source = sources[level];
      return source && "column" in source ? source.column : [];
    }),
  );
  const available = Array.from(
    { length: countColumns(table) },
    (_, column) => column,
  ).filter((column) => !placeColumns.has(column));
  // Copied rows can end in empty cells.
  const last = available.findLastIndex((column) =>
    table.some(({ cells }) => cells[column]),
  );
  const header = hasHeader ? readHeader(table) : [];
  const isNamed =
    header.filter((part) => part === "text").length >= SET_LENGTH.min;

  let previous: SetColumnRole = "modelAnswer";
  return available.slice(0, last + 1).map((column) => {
    const part = header[column];
    const named = part === "text" || part === "modelAnswer" ? part : "skip";
    const next =
      withAnswers && previous === "text" ? "modelAnswer" : "text";
    const wanted = choices[column] ?? (isNamed ? named : next);
    const role = wanted === "modelAnswer" && !withAnswers ? "skip" : wanted;
    if (role !== "skip") previous = role;
    return { column, role };
  });
}

/** Reads one question set per row. Every set in a list has the same length. */
export function readSets(
  table: TableRow[],
  options: Options,
): {
  length: number;
  columns: SetColumn[];
  rows: SetRow[];
  problem: string | null;
} {
  const { withAnswers, hasHeader, sources } = options;
  const columns = readColumns(table, options);
  const data = table.slice(hasHeader ? 1 : 0);
  if (data.length === 0) {
    return { length: 0, columns, rows: [], problem: null };
  }
  const columnsOf = (wanted: SetColumnRole) =>
    columns.filter(({ role }) => role === wanted).map(({ column }) => column);
  const questions = columnsOf("text");
  const answers = columnsOf("modelAnswer");

  const rows = data.map(({ row, cells }) => {
    const set = {
      field: readSource(sources.field, cells),
      course: readSource(sources.course, cells),
      topic: readSource(sources.topic, cells),
      questions: questions.map((column, index) => ({
        text: cells[column] ?? "",
        modelAnswer: cells[answers[index] ?? -1] ?? "",
      })),
    };
    return { row, ...set, problem: findProblem(set, withAnswers) };
  });
  return {
    length: questions.length,
    columns,
    rows,
    problem: findListProblem(questions.length, answers.length, withAnswers),
  };
}

function findListProblem(
  length: number,
  answers: number,
  withAnswers: boolean,
) {
  if (withAnswers && answers !== length) {
    return `Listede ${length} soru ve ${answers} cevap sütunu var, ama her sorunun bir cevap sütunu olmalı. Sütun seçimini düzeltin. Listede cevap yoksa “Cevaplar da var” ayarını kapatın.`;
  }
  if (length < SET_LENGTH.min) {
    return `Bir sette en az ${SET_LENGTH.min} soru olmalı. Her soru ayrı bir sütunda durmalı.`;
  }
  if (length > SET_LENGTH.max) {
    return `Bir sette en çok ${SET_LENGTH.max} soru olabilir. Listede ${length} soru sütunu var.`;
  }
  return null;
}

function findProblem(
  set: Omit<SetRow, "row" | "problem">,
  withAnswers: boolean,
) {
  for (const [index, question] of set.questions.entries()) {
    const position = index + 1;
    if (!question.text) return `${position}. soru eksik`;
    if (withAnswers && !question.modelAnswer) return `${position}. cevap eksik`;
    if (!questionText.safeParse(question.text).success) {
      return `${position}. soru çok uzun`;
    }
    if (!modelAnswer.safeParse(question.modelAnswer).success) {
      return `${position}. cevap çok uzun`;
    }
  }
  const placeProblem = findPlaceProblem(set);
  if (placeProblem) return placeProblem;
  // A wrong number of questions is the whole list's problem, not the row's.
  const parsed = bulkSetSchema.safeParse(set);
  return parsed.error?.issues.some(({ path }) => path[0] !== "questions")
    ? "Alan, ders ya da konu çok uzun"
    : null;
}
