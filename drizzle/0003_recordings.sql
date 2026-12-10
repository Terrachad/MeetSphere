CREATE TABLE "recording" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"meeting_code" text NOT NULL,
	"object_key" text NOT NULL,
	"bytes" bigint NOT NULL,
	"mime_type" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "recording_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
ALTER TABLE "recording" ADD CONSTRAINT "recording_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recording_owner_idx" ON "recording" USING btree ("owner_id");