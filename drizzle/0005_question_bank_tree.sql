-- Starts the question bank and exams over: the old categories don't fit the new
-- tree. Classes, students and members stay. Dropping the categories also drops
-- the constraints that pointed at them.
DELETE FROM "attempts";--> statement-breakpoint
DELETE FROM "exams";--> statement-breakpoint
DELETE FROM "questions";--> statement-breakpoint
CREATE TABLE "places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"level" text NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "places_level_parent_check" CHECK (("places"."level" = 'field') = ("places"."parent_id" is null))
);
--> statement-breakpoint
CREATE TABLE "slot_questions" (
	"organization_id" text NOT NULL,
	"slot_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	CONSTRAINT "slot_questions_slot_id_question_id_pk" PRIMARY KEY("slot_id","question_id")
);
--> statement-breakpoint
ALTER TABLE "categories" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "categories" CASCADE;--> statement-breakpoint
DROP INDEX "exam_slots_categoryId_idx";--> statement-breakpoint
DROP INDEX "questions_categoryId_idx";--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "place_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "type" text DEFAULT 'basic' NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_parent_id_places_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_questions" ADD CONSTRAINT "slot_questions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_questions" ADD CONSTRAINT "slot_questions_slot_id_exam_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."exam_slots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_questions" ADD CONSTRAINT "slot_questions_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "places_organizationId_idx" ON "places" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "places_parentId_name_idx" ON "places" USING btree ("parent_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "places_organizationId_name_field_idx" ON "places" USING btree ("organization_id","name") WHERE "places"."parent_id" is null;--> statement-breakpoint
CREATE INDEX "slot_questions_organizationId_idx" ON "slot_questions" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "slot_questions_questionId_idx" ON "slot_questions" USING btree ("question_id");--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "questions_placeId_idx" ON "questions" USING btree ("place_id");--> statement-breakpoint
ALTER TABLE "exam_slots" DROP COLUMN "category_id";--> statement-breakpoint
ALTER TABLE "questions" DROP COLUMN "category_id";