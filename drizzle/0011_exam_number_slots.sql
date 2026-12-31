ALTER TABLE "exam_slots" ADD COLUMN "number_text" text;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD COLUMN "min_number" integer;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD COLUMN "max_number" integer;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "has_minimums" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "minimum_percent" integer;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD CONSTRAINT "exam_slots_number_check" CHECK (case when "exam_slots"."number_text" is null then "exam_slots"."min_number" is null and "exam_slots"."max_number" is null else "exam_slots"."heading" is null and "exam_slots"."link_id" is null end);--> statement-breakpoint
UPDATE "exams" SET "has_minimums" = true WHERE EXISTS (
	SELECT 1 FROM "exam_slots"
	JOIN "exam_sections" ON "exam_sections"."id" = "exam_slots"."section_id"
	WHERE "exam_sections"."exam_id" = "exams"."id" AND "exam_slots"."min_points" > 0
);
