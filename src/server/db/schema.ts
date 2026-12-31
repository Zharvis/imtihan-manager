import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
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

// Connected questions that are always asked together. They live in `questions`.
export const questionSets = pgTable(
  "question_sets",
  {
    id: id(),
    organizationId: organizationId(),
    // For all its questions. Null while uncategorized.
    placeId: uuid("place_id").references(() => places.id),
    title: text("title"),
    archivedAt: timestamp("archived_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("question_sets_organizationId_idx").on(table.organizationId),
    index("question_sets_placeId_idx").on(table.placeId),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: id(),
    organizationId: organizationId(),
    // A field, course or topic. Null while uncategorized, or in a set.
    placeId: uuid("place_id").references(() => places.id),
    // Only for a question of a set, which holds its place and is archived whole.
    setId: uuid("set_id").references(() => questionSets.id, {
      onDelete: "cascade",
    }),
    setPosition: integer("set_position"),
    type: text("type", { enum: QUESTION_TYPES }).notNull().default("basic"),
    text: text("text").notNull(),
    // Only for a number question: what its number is drawn from, both included.
    minNumber: integer("min_number"),
    maxNumber: integer("max_number"),
    modelAnswer: text("model_answer"),
    archivedAt: timestamp("archived_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("questions_organizationId_idx").on(table.organizationId),
    index("questions_placeId_idx").on(table.placeId),
    index("questions_setId_idx").on(table.setId),
    check(
      "questions_set_check",
      sql`(${table.setId} is null) = (${table.setPosition} is null) and (${table.setId} is null or (${table.placeId} is null and ${table.archivedAt} is null))`,
    ),
    check(
      "questions_number_check",
      sql`case when ${table.type} = 'number' then ${table.minNumber} is not null and ${table.maxNumber} is not null and ${table.minNumber} < ${table.maxNumber} else ${table.minNumber} is null and ${table.maxNumber} is null end`,
    ),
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
    // How the slots get their minimums when the exam is created.
    hasMinimums: boolean("has_minimums").notNull().default(false),
    minimumPercent: integer("minimum_percent"),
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

// Linked slots: consecutive slots of a section that one question set fills.
export const slotLinks = pgTable(
  "slot_links",
  {
    id: id(),
    organizationId: organizationId(),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => examSections.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("slot_links_organizationId_idx").on(table.organizationId),
    index("slot_links_sectionId_idx").on(table.sectionId),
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
    // Null for a slot that draws a question of its own.
    linkId: uuid("link_id").references(() => slotLinks.id, {
      onDelete: "cascade",
    }),
    position: integer("position").notNull(),
    // Only for a fixed slot, which asks this instead of drawing a question.
    heading: text("heading"),
    // Only for a number slot, which asks this with a number from its range. A
    // draft's range can be unfinished.
    numberText: text("number_text"),
    minNumber: integer("min_number"),
    maxNumber: integer("max_number"),
    // Null in a draft until someone sets it.
    maxPoints: doublePrecision("max_points"),
    // In a draft its own, which the exam's rule can overrule. Then the result.
    minPoints: doublePrecision("min_points").notNull().default(0),
  },
  (table) => [
    index("exam_slots_organizationId_idx").on(table.organizationId),
    index("exam_slots_sectionId_idx").on(table.sectionId),
    index("exam_slots_linkId_idx").on(table.linkId),
    check(
      "exam_slots_heading_check",
      sql`${table.heading} is null or ${table.linkId} is null`,
    ),
    check(
      "exam_slots_number_check",
      sql`case when ${table.numberText} is null then ${table.minNumber} is null and ${table.maxNumber} is null else ${table.heading} is null and ${table.linkId} is null end`,
    ),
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

// The question sets picked for linked slots.
export const linkSets = pgTable(
  "link_sets",
  {
    organizationId: organizationId(),
    linkId: uuid("link_id")
      .notNull()
      .references(() => slotLinks.id, { onDelete: "cascade" }),
    setId: uuid("set_id")
      .notNull()
      .references(() => questionSets.id),
  },
  (table) => [
    primaryKey({ columns: [table.linkId, table.setId] }),
    index("link_sets_organizationId_idx").on(table.organizationId),
    index("link_sets_setId_idx").on(table.setId),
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
    // Null for a fixed or number slot, whose own text is copied.
    questionId: uuid("question_id").references(() => questions.id),
    // The set that was drawn, when the question came from one.
    setId: uuid("set_id").references(() => questionSets.id),
    status: text("status", { enum: DRAW_STATUSES }).notNull().default("open"),
    // Copies, so editing the question later doesn't change old results.
    questionText: text("question_text").notNull(),
    // Only for a number question, whose copied texts keep the placeholder.
    minNumber: integer("min_number"),
    maxNumber: integer("max_number"),
    number: integer("number"),
    replacedNumbers: jsonb("replaced_numbers")
      .$type<number[]>()
      .notNull()
      .default([]),
    setTitle: text("set_title"),
    modelAnswer: text("model_answer"),
    criteria: jsonb("criteria").$type<Criterion[]>().notNull(),
    maxPoints: doublePrecision("max_points").notNull(),
    minPoints: doublePrecision("min_points").notNull().default(0),
    marks: jsonb("marks").$type<Marks>().notNull().default({}),
    points: doublePrecision("points"),
    note: text("note").notNull().default(""),
    // Raised when a replacement changes this draw in place, so that a score
    // meant for what it was before is refused.
    revision: integer("revision").notNull().default(0),
    drawnAt: timestamp("drawn_at").defaultNow().notNull(),
  },
  (table) => [
    index("draws_organizationId_idx").on(table.organizationId),
    index("draws_studentId_idx").on(table.studentId),
    index("draws_questionId_idx").on(table.questionId),
    index("draws_setId_idx").on(table.setId),
    uniqueIndex("draws_attemptId_questionId_idx").on(
      table.attemptId,
      table.questionId,
    ),
    uniqueIndex("draws_attemptId_slotId_current_idx")
      .on(table.attemptId, table.slotId)
      .where(sql`${table.status} in ('open', 'scored')`),
  ],
);
