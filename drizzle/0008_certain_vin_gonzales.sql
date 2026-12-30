ALTER TABLE "draws" ADD COLUMN "min_number" integer;--> statement-breakpoint
ALTER TABLE "draws" ADD COLUMN "max_number" integer;--> statement-breakpoint
ALTER TABLE "draws" ADD COLUMN "number" integer;--> statement-breakpoint
ALTER TABLE "draws" ADD COLUMN "replaced_numbers" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "min_number" integer;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "max_number" integer;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_number_check" CHECK (case when "questions"."type" = 'number' then "questions"."min_number" is not null and "questions"."max_number" is not null and "questions"."min_number" < "questions"."max_number" else "questions"."min_number" is null and "questions"."max_number" is null end);