CREATE TABLE "link_sets" (
	"organization_id" text NOT NULL,
	"link_id" uuid NOT NULL,
	"set_id" uuid NOT NULL,
	CONSTRAINT "link_sets_link_id_set_id_pk" PRIMARY KEY("link_id","set_id")
);
--> statement-breakpoint
CREATE TABLE "question_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"place_id" uuid,
	"title" text,
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slot_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"section_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "draws" ADD COLUMN "set_id" uuid;--> statement-breakpoint
ALTER TABLE "draws" ADD COLUMN "set_title" text;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD COLUMN "link_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "set_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "set_position" integer;--> statement-breakpoint
ALTER TABLE "link_sets" ADD CONSTRAINT "link_sets_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_sets" ADD CONSTRAINT "link_sets_link_id_slot_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."slot_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_sets" ADD CONSTRAINT "link_sets_set_id_question_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."question_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_sets" ADD CONSTRAINT "question_sets_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_sets" ADD CONSTRAINT "question_sets_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_links" ADD CONSTRAINT "slot_links_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_links" ADD CONSTRAINT "slot_links_section_id_exam_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."exam_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "link_sets_organizationId_idx" ON "link_sets" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "link_sets_setId_idx" ON "link_sets" USING btree ("set_id");--> statement-breakpoint
CREATE INDEX "question_sets_organizationId_idx" ON "question_sets" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "question_sets_placeId_idx" ON "question_sets" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "slot_links_organizationId_idx" ON "slot_links" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "slot_links_sectionId_idx" ON "slot_links" USING btree ("section_id");--> statement-breakpoint
ALTER TABLE "draws" ADD CONSTRAINT "draws_set_id_question_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."question_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_slots" ADD CONSTRAINT "exam_slots_link_id_slot_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."slot_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_set_id_question_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."question_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "draws_setId_idx" ON "draws" USING btree ("set_id");--> statement-breakpoint
CREATE INDEX "exam_slots_linkId_idx" ON "exam_slots" USING btree ("link_id");--> statement-breakpoint
CREATE INDEX "questions_setId_idx" ON "questions" USING btree ("set_id");--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_set_check" CHECK (("questions"."set_id" is null) = ("questions"."set_position" is null) and ("questions"."set_id" is null or ("questions"."place_id" is null and "questions"."archived_at" is null)));