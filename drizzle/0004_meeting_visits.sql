CREATE TABLE "meeting_visit" (
	"meeting_id" text NOT NULL,
	"user_id" text NOT NULL,
	"first_joined_at" timestamp NOT NULL,
	"last_joined_at" timestamp NOT NULL,
	CONSTRAINT "meeting_visit_meeting_id_user_id_pk" PRIMARY KEY("meeting_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "meeting_visit" ADD CONSTRAINT "meeting_visit_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_visit" ADD CONSTRAINT "meeting_visit_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_visit_user_idx" ON "meeting_visit" USING btree ("user_id","last_joined_at");