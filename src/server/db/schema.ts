import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { ATTEMPT_STATUSES, DRAW_STATUSES } from "../../shared/schemas/attempt.js";
import { EXAM_STATUSES } from "../../shared/schemas/exam.js";
import { PLACE_LEVELS } from "../../shared/schemas/place.js";
import { QUESTION_TYPES } from "../../shared/schemas/question.js";
import {
  CRITERION_KINDS,
  type Criterion,
  type Marks,
} from "../../shared/scoring.js";
import { organization, user } from "./auth-schema.js";

// Better Auth tables, generated with its CLI.
export * from "./auth-schema.js";

// Tenant-scoped tables: each needs an indexed, non-null organizationId.
const organizationId = () =>
  text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at").defaultNow().notNull();

// References without onDelete block deleting a row that's in use. The routes
// turn that error into a 409.
export const classes = pgTable(
  "classes",
  {
    id: id(),
    organizationId: organizationId(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("classes_organizationId_idx").on(table.organizationId)],
);

export const students = pgTable(
  "students",
  {
    id: id(),
    organizationId: organizationId(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    studentNumber: text("student_number"),
    archivedAt: timestamp("archived_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("students_organizationId_idx").on(table.organizationId),
    index("students_classId_idx").on(table.classId),
  ],
);

// The tree questions are sorted into: fields, their courses, their topics.
export const places = pgTable(
  "places",
  {
    id: id(),
    organizationId: organizationId(),
    level: text("level", { enum: PLACE_LEVELS }).notNull(),
    parentId: uuid("parent_id").references((): AnyPgColumn => places.id),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("places_organizationId_idx").on(table.organizationId),
    uniqueIndex("places_parentId_name_idx").on(table.parentId, table.name),
    uniqueIndex("places_organizationId_name_field_idx")
      .on(table.organizationId, table.name)
      .where(sql`${table.parentId} is null`),
    check(
      "places_level_parent_check",
      sql`(${table.level} = 'field') = (${table.parentId} is null)`,
    ),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: id(),
    organizationId: organizationId(),
    // A field, course or topic. Null while uncategorized.
    placeId: uuid("place_id").references(() => places.id),
    type: text("type", { enum: QUESTION_TYPES }).notNull().default("basic"),
    text: text("text").notNull(),
    modelAnswer: text("model_answer"),
    archivedAt: timestamp("archived_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("questions_organizationId_idx").on(table.organizationId),
    index("questions_placeId_idx").on(table.placeId),
  ],
);

export const criteria = pgTable(
  "criteria",
  {
    id: id(),
    organizationId: organizationId(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label").notNull(),
    kind: text("kind", { enum: CRITERION_KINDS }).notNull(),
    weight: doublePrecision("weight").notNull().default(1),
    maxCount: integer("max_count"),
  },
  (table) => [
    index("criteria_organizationId_idx").on(table.organizationId),
    index("criteria_questionId_idx").on(table.questionId),
  ],
);

export const exams = pgTable(
  "exams",
  {
    id: id(),
    organizationId: organizationId(),
    title: text("title").notNull(),
    status: text("status", { enum: EXAM_STATUSES }).notNull().default("draft"),
    archivedAt: timestamp("archived_at"),
    createdAt: createdAt(),
  },
  (table) => [index("exams_organizationId_idx").on(table.organizationId)],
);

export const examClasses = pgTable(
  "exam_classes",
  {
    organizationId: organizationId(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
  },
  (table) => [
    primaryKey({ columns: [table.examId, table.classId] }),
    index("exam_classes_organizationId_idx").on(table.organizationId),
    index("exam_classes_classId_idx").on(table.classId),
  ],
);

export const examSections = pgTable(
  "exam_sections",
  {
    id: id(),
    organizationId: organizationId(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
  },
  (table) => [
    index("exam_sections_organizationId_idx").on(table.organizationId),
    index("exam_sections_examId_idx").on(table.examId),
  ],
);

export const examSlots = pgTable(
  "exam_slots",
  {
    id: id(),
    organizationId: organizationId(),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => examSections.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    // Null in a draft until someone sets it.
    maxPoints: doublePrecision("max_points"),
  },
  (table) => [
    index("exam_slots_organizationId_idx").on(table.organizationId),
    index("exam_slots_sectionId_idx").on(table.sectionId),
  ],
);

// The questions picked for a slot, which each student's is drawn from.
export const slotQuestions = pgTable(
  "slot_questions",
  {
    organizationId: organizationId(),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => examSlots.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id),
  },
  (table) => [
    primaryKey({ columns: [table.slotId, table.questionId] }),
    index("slot_questions_organizationId_idx").on(table.organizationId),
    index("slot_questions_questionId_idx").on(table.questionId),
  ],
);

export const attempts = pgTable(
  "attempts",
  {
    id: id(),
    organizationId: organizationId(),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id),
    examinerId: text("examiner_id")
      .notNull()
      .references(() => user.id),
    status: text("status", { enum: ATTEMPT_STATUSES })
      .notNull()
      .default("in_progress"),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at"),
    cancelledAt: timestamp("cancelled_at"),
  },
  (table) => [
    index("attempts_organizationId_startedAt_idx").on(
      table.organizationId,
      table.startedAt,
    ),
    index("attempts_examId_idx").on(table.examId),
    index("attempts_studentId_idx").on(table.studentId),
    index("attempts_examinerId_idx").on(table.examinerId),
  ],
);

export const attemptReopenings = pgTable(
  "attempt_reopenings",
  {
    id: id(),
    organizationId: organizationId(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    // When the attempt had been finished, which reopening clears.
    finishedAt: timestamp("finished_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("attempt_reopenings_organizationId_idx").on(table.organizationId),
    index("attempt_reopenings_attemptId_idx").on(table.attemptId),
  ],
);

export const attemptTakeovers = pgTable(
  "attempt_takeovers",
  {
    id: id(),
    organizationId: organizationId(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    previousExaminerId: text("previous_examiner_id")
      .notNull()
      .references(() => user.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (table) => [
    index("attempt_takeovers_organizationId_idx").on(table.organizationId),
    index("attempt_takeovers_attemptId_idx").on(table.attemptId),
  ],
);

export const draws = pgTable(
  "draws",
  {
    id: id(),
    organizationId: organizationId(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => examSlots.id),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id),
    status: text("status", { enum: DRAW_STATUSES }).notNull().default("open"),
    // Copies, so editing the question later doesn't change old results.
    questionText: text("question_text").notNull(),
    modelAnswer: text("model_answer"),
    criteria: jsonb("criteria").$type<Criterion[]>().notNull(),
    maxPoints: doublePrecision("max_points").notNull(),
    marks: jsonb("marks").$type<Marks>().notNull().default({}),
    points: doublePrecision("points"),
    note: text("note").notNull().default(""),
    drawnAt: timestamp("drawn_at").defaultNow().notNull(),
  },
  (table) => [
    index("draws_organizationId_idx").on(table.organizationId),
    index("draws_studentId_idx").on(table.studentId),
    index("draws_questionId_idx").on(table.questionId),
    uniqueIndex("draws_attemptId_questionId_idx").on(
      table.attemptId,
      table.questionId,
    ),
    uniqueIndex("draws_attemptId_slotId_current_idx")
      .on(table.attemptId, table.slotId)
      .where(sql`${table.status} in ('open', 'scored')`),
  ],
);
