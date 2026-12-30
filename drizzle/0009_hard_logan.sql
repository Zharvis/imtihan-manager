ALTER TABLE "draws" ALTER COLUMN "question_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD COLUMN "heading" text;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD CONSTRAINT "exam_slots_heading_check" CHECK ("exam_slots"."heading" is null or "exam_slots"."link_id" is null);