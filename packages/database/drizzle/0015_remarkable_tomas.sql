CREATE TABLE "club_integrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"provider" varchar(64) NOT NULL,
	"secret_sealed" text,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(32) DEFAULT 'connected' NOT NULL,
	"last_verified_at" timestamp with time zone,
	"connected_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_integrations" ADD CONSTRAINT "club_integrations_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_integrations" ADD CONSTRAINT "club_integrations_connected_by_users_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_integrations_club_provider_unique" ON "club_integrations" USING btree ("club_id","provider");--> statement-breakpoint
CREATE INDEX "club_integrations_club_idx" ON "club_integrations" USING btree ("club_id");