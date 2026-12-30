import { bulkSetSchema, SET_LENGTH } from "../../shared/schemas/question-set.ts";
import { PLACE_LEVELS, type PlaceLevel } from "../../shared/schemas/place.ts";
import { modelAnswer, questionText } from "../../shared/schemas/question.ts";
import {
  countColumns,
  findPlaceProblem,
  readSource,
  type PlaceSources,
  type TableRow,
} from "./question-rows.ts";

export interface SetRow extends Record<PlaceLevel, string> {
  row: number;
  questions: { text: string; modelAnswer: string }[];
  problem: string | null;
}

interface Options {
  /** Each question's column is followed by its answer's. */
  withAnswers: boolean;
  hasHeader: boolean;
  /** Their columns aren't read as questions. */
  sources: PlaceSources;
}

/** Reads one question set per row. Every set in a list has the same length. */
export function readSets(
  table: TableRow[],
  { withAnswers, hasHeader, sources }: Options,
): { length: number; rows: SetRow[]; problem: string | null } {
  const data = table.slice(hasHeader ? 1 : 0);
  if (data.length === 0) return { length: 0, rows: [], problem: null };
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
  const columns = available.slice(0, last + 1);
  const width = withAnswers ? 2 : 1;
  const length = Math.ceil(columns.length / width);

  const rows = data.map(({ row, cells }) => {
    const read = (index: number) => cells[columns[index]!] ?? "";
    const set = {
      field: readSource(sources.field, cells),
      course: readSource(sources.course, cells),
      topic: readSource(sources.topic, cells),
      questions: Array.from({ length }, (_, index) => ({
        text: read(index * width),
        modelAnswer: withAnswers ? read(index * width + 1) : "",
      })),
    };
    return { row, ...set, problem: findProblem(set, withAnswers) };
  });
  return {
    length,
    rows,
    problem: findListProblem(columns.length, length, width),
  };
}

function findListProblem(columns: number, length: number, width: number) {
  if (columns % width !== 0) {
    return `Listede sorular ve cevaplar için ${columns} sütun var, ama her sorunun yanında bir cevap sütunu olmalı. Listede cevap yoksa “Cevaplar da var” ayarını kapatın.`;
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
