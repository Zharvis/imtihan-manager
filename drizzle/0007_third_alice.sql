ALTER TABLE "draws" ADD COLUMN "min_points" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD COLUMN "min_points" double precision DEFAULT 0 NOT NULL;