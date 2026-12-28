CREATE TABLE "attempt_takeovers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"attempt_id" uuid NOT NULL,
	"previous_examiner_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "archived_at" timestamp;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "archived_at" timestamp;--> statement-breakpoint
ALTER TABLE "attempt_takeovers" ADD CONSTRAINT "attempt_takeovers_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_takeovers" ADD CONSTRAINT "attempt_takeovers_attempt_id_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_takeovers" ADD CONSTRAINT "attempt_takeovers_previous_examiner_id_user_id_fk" FOREIGN KEY ("previous_examiner_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_takeovers" ADD CONSTRAINT "attempt_takeovers_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempt_takeovers_organizationId_idx" ON "attempt_takeovers" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "attempt_takeovers_attemptId_idx" ON "attempt_takeovers" USING btree ("attempt_id");