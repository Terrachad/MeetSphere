CREATE TABLE "meeting_entry" (
	"meeting_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" text NOT NULL,
	"asked_at" timestamp NOT NULL,
	CONSTRAINT "meeting_entry_meeting_id_user_id_pk" PRIMARY KEY("meeting_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "meeting" ADD COLUMN "ask_to_join" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting" ADD COLUMN "locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_entry" ADD CONSTRAINT "meeting_entry_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_entry" ADD CONSTRAINT "meeting_entry_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_entry_status_idx" ON "meeting_entry" USING btree ("meeting_id","status");